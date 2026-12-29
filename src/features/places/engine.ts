import { z } from "zod";

import type { ServiceType } from "../../services/database.types";
import { decodeJwtRole } from "../auth/jwt";

import { PLACES_AUTH, PLACES_FAILED, PLACES_NOT_READY, PLACES_QUERY, PlacesFailure } from "./errors";
import {
  driveSeconds,
  haversineMeters,
  placeQuery,
  rankPlaces,
  readPlaces,
  SEARCH_RADIUS_METERS,
  type NearbyPlace,
  type PlaceQuery,
  type RawPlace,
} from "./match";

const PLACES_ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const FIELD_MASK = "places.id,places.displayName,places.location,places.formattedAddress,places.businessStatus,places.currentOpeningHours.openNow";
const MATRIX_ENDPOINT = "https://maps.googleapis.com/maps/api/distancematrix/json";

const requestSchema = z.object({
  latitude: z.number().finite().gte(-90).lte(90),
  longitude: z.number().finite().gte(-180).lte(180),
  serviceType: z.enum(["gas_station", "tire_shop", "mechanic", "tow_truck"]),
  brand: z.string().trim().max(40).optional(),
});

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type NearbyHttpInput = {
  method: string;
  authorization: string | null;
  body: unknown;
  apiKey: string | undefined;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
};

type MatrixLeg = { distanceMeters: number; durationSeconds: number } | null;

function abortError(): Error {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw abortError();
  }
}

export { decodeJwtRole };

function linkSignal(parent: AbortSignal | undefined) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  const onAbort = () => controller.abort();
  parent?.addEventListener("abort", onAbort);
  return {
    signal: controller.signal,
    done() {
      clearTimeout(timer);
      parent?.removeEventListener("abort", onAbort);
    },
  };
}

async function searchText(input: {
  apiKey: string;
  latitude: number;
  longitude: number;
  query: PlaceQuery;
  openNow: boolean;
  fetchImpl: FetchLike;
  signal: AbortSignal;
}): Promise<unknown> {
  const body: Record<string, unknown> = {
    textQuery: input.query.textQuery,
    pageSize: 8,
    languageCode: "tr",
    regionCode: "TR",
    openNow: input.openNow,
    rankPreference: "DISTANCE",
    locationBias: {
      circle: {
        center: { latitude: input.latitude, longitude: input.longitude },
        radius: SEARCH_RADIUS_METERS,
      },
    },
  };
  if (input.query.includedType) {
    body.includedType = input.query.includedType;
  }
  const response = await input.fetchImpl(PLACES_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "X-Goog-Api-Key": input.apiKey,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify(body),
    signal: input.signal,
  });
  if (!response.ok) {
    console.warn("places search failed", response.status);
    throw new PlacesFailure(502, PLACES_FAILED);
  }
  const payload = (await response.json().catch(() => null)) as unknown;
  if (payload == null) {
    throw new PlacesFailure(502, PLACES_FAILED);
  }
  return payload;
}

function readMatrix(payload: unknown, count: number): MatrixLeg[] {
  const parsed = z
    .object({
      status: z.string(),
      rows: z.array(
        z.object({
          elements: z.array(
            z.object({
              status: z.string(),
              distance: z.object({ value: z.number() }).optional(),
              duration: z.object({ value: z.number() }).optional(),
            }),
          ),
        }),
      ),
    })
    .safeParse(payload);
  if (!parsed.success || parsed.data.status !== "OK" || !parsed.data.rows[0]) {
    return Array.from({ length: count }, () => null);
  }
  const elements = parsed.data.rows[0].elements;
  return Array.from({ length: count }, (_, index) => {
    const element = elements[index];
    if (!element || element.status !== "OK" || element.distance == null || element.duration == null) {
      return null;
    }
    const distanceMeters = Math.round(element.distance.value);
    const durationSeconds = Math.round(element.duration.value);
    if (distanceMeters < 0 || distanceMeters > 500_000 || durationSeconds <= 0 || durationSeconds > 86_400) {
      return null;
    }
    return { distanceMeters, durationSeconds };
  });
}

async function measure(input: {
  apiKey: string;
  latitude: number;
  longitude: number;
  places: RawPlace[];
  fetchImpl: FetchLike;
  signal: AbortSignal;
}): Promise<MatrixLeg[]> {
  if (input.places.length === 0) {
    return [];
  }
  const origin = `${input.latitude},${input.longitude}`;
  const destinations = input.places.map((place) => `${place.latitude},${place.longitude}`).join("|");
  const url = `${MATRIX_ENDPOINT}?origins=${encodeURIComponent(origin)}&destinations=${encodeURIComponent(destinations)}&mode=driving&language=tr&units=metric&key=${encodeURIComponent(input.apiKey)}`;
  try {
    const response = await input.fetchImpl(url, { signal: input.signal });
    if (!response.ok) {
      console.warn("distance matrix failed", response.status);
      return Array.from({ length: input.places.length }, () => null);
    }
    const payload = (await response.json().catch(() => null)) as unknown;
    return readMatrix(payload, input.places.length);
  } catch (error) {
    if (input.signal.aborted) {
      throw error;
    }
    console.warn("distance matrix skipped");
    return Array.from({ length: input.places.length }, () => null);
  }
}

function withTravel(origin: { latitude: number; longitude: number }, places: RawPlace[], matrix: MatrixLeg[]): NearbyPlace[] {
  return places.map((place, index) => {
    const measured = matrix[index];
    const distanceMeters = measured?.distanceMeters ?? Math.round(haversineMeters(origin, place));
    const durationSeconds = measured?.durationSeconds ?? driveSeconds(distanceMeters);
    return {
      id: place.id,
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      distanceMeters,
      durationSeconds,
      openNow: place.openNow,
      address: place.address,
    };
  });
}

async function collectPlaces(input: {
  apiKey: string;
  latitude: number;
  longitude: number;
  serviceType: ServiceType;
  brand: string | undefined;
  fetchImpl: FetchLike;
  signal: AbortSignal;
}): Promise<NearbyPlace[]> {
  const query = placeQuery(input.serviceType, input.brand ?? null);
  const origin = { latitude: input.latitude, longitude: input.longitude };
  let found = readPlaces(
    await searchText({ ...input, query, openNow: true }),
    true,
  );
  if (found.length === 0) {
    found = readPlaces(await searchText({ ...input, query, openNow: false }), false);
  }
  if (found.length === 0 && query.includedType) {
    found = readPlaces(await searchText({ ...input, query: { textQuery: query.textQuery }, openNow: false }), false);
  }
  const nearest = [...found]
    .sort((left, right) => haversineMeters(origin, left) - haversineMeters(origin, right))
    .slice(0, 8);
  const matrix = await measure({ ...input, places: nearest });
  return rankPlaces(withTravel(origin, nearest, matrix));
}

export async function handleNearbyHttp(input: NearbyHttpInput): Promise<{ status: number; body: { places: NearbyPlace[] } | { error: string } }> {
  const linked = linkSignal(input.signal);
  try {
    if (input.method !== "POST") {
      throw new PlacesFailure(405, PLACES_FAILED);
    }
    if ((await decodeJwtRole(input.authorization)) !== "authenticated" || !input.authorization) {
      throw new PlacesFailure(401, PLACES_AUTH);
    }
    const request = requestSchema.safeParse(input.body);
    if (!request.success) {
      throw new PlacesFailure(400, PLACES_QUERY);
    }
    const apiKey = input.apiKey?.trim() ?? "";
    if (apiKey.length < 10) {
      throw new PlacesFailure(503, PLACES_NOT_READY);
    }
    throwIfAborted(input.signal);
    const places = await collectPlaces({
      apiKey,
      latitude: request.data.latitude,
      longitude: request.data.longitude,
      serviceType: request.data.serviceType,
      brand: request.data.brand,
      fetchImpl: input.fetchImpl ?? fetch,
      signal: linked.signal,
    });
    return { status: 200, body: { places } };
  } catch (error) {
    if (input.signal?.aborted || (error instanceof Error && error.name === "AbortError" && input.signal?.aborted)) {
      throw abortError();
    }
    if (error instanceof PlacesFailure) {
      return { status: error.status, body: { error: error.message } };
    }
    if (error instanceof Error && error.name === "AbortError") {
      return { status: 502, body: { error: PLACES_FAILED } };
    }
    return { status: 502, body: { error: PLACES_FAILED } };
  } finally {
    linked.done();
  }
}
