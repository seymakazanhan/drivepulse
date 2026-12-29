import { z } from "zod";

import type { ServiceType } from "../../services/database.types";

export const SEARCH_RADIUS_METERS = 12_000;
const CITY_METERS_PER_HOUR = 28_000;

export type LatLng = {
  latitude: number;
  longitude: number;
};

export type PlaceQuery = {
  textQuery: string;
  includedType?: "gas_station" | "car_repair";
};

export type RawPlace = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  openNow: boolean;
  address: string | null;
};

export type NearbyPlace = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  durationSeconds: number;
  openNow: boolean;
  address: string | null;
};

const googlePlace = z.object({
  id: z.string().trim().min(1).max(200),
  displayName: z.object({ text: z.string().trim().min(1).max(120) }),
  location: z.object({
    latitude: z.number().finite().gte(-90).lte(90),
    longitude: z.number().finite().gte(-180).lte(180),
  }),
  formattedAddress: z.string().optional(),
  businessStatus: z.string().optional(),
  currentOpeningHours: z.object({ openNow: z.boolean().optional() }).optional(),
});

const googlePayload = z.object({
  places: z.array(z.unknown()).optional(),
});

const nearbyPlaceSchema = z.object({
  id: z.string().trim().min(1).max(200),
  name: z.string().trim().min(1).max(120),
  latitude: z.number().finite().gte(-90).lte(90),
  longitude: z.number().finite().gte(-180).lte(180),
  distanceMeters: z.number().int().nonnegative().max(500_000),
  durationSeconds: z.number().int().positive().max(86_400),
  openNow: z.boolean(),
  address: z.string().max(180).nullable(),
});

const nearbyResponseSchema = z.object({
  places: z.array(nearbyPlaceSchema).max(8),
});

export function cleanBrand(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const cleaned = value.replace(/[^0-9A-Za-zÀ-ÿĞğİıŞşÖöÜüÇç .'-]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  return cleaned || null;
}

export function placeQuery(serviceType: ServiceType, brand: string | null): PlaceQuery {
  switch (serviceType) {
    case "gas_station":
      return { textQuery: "akaryakıt istasyonu", includedType: "gas_station" };
    case "tire_shop":
      return { textQuery: "lastikçi", includedType: "car_repair" };
    case "mechanic": {
      const name = cleanBrand(brand);
      return { textQuery: name ? `${name} yetkili oto servis` : "yetkili oto servis", includedType: "car_repair" };
    }
    case "tow_truck":
      return { textQuery: "çekici yol yardım" };
  }
}

export function haversineMeters(from: LatLng, to: LatLng): number {
  const earth = 6_371_000;
  const lat1 = (from.latitude * Math.PI) / 180;
  const lat2 = (to.latitude * Math.PI) / 180;
  const dLat = ((to.latitude - from.latitude) * Math.PI) / 180;
  const dLng = ((to.longitude - from.longitude) * Math.PI) / 180;
  const arc = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earth * Math.asin(Math.min(1, Math.sqrt(arc)));
}

export function driveSeconds(meters: number): number {
  const seconds = Math.round((Math.max(0, meters) / CITY_METERS_PER_HOUR) * 3600);
  return Math.max(60, seconds);
}

export function formatDistance(meters: number): string {
  const safe = Math.max(0, meters);
  if (safe < 1000) {
    const rounded = Math.max(10, Math.round(safe / 10) * 10);
    return `${rounded} m`;
  }
  const kilometers = Math.round((safe / 1000) * 10) / 10;
  return `${kilometers.toFixed(1)} km`;
}

export function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(Math.max(0, seconds) / 60));
  if (minutes < 60) {
    return `${minutes} dk`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} sa` : `${hours} sa ${rest} dk`;
}

export function readPlaces(payload: unknown, assumeOpen: boolean): RawPlace[] {
  const parsed = googlePayload.safeParse(payload);
  if (!parsed.success || !parsed.data.places) {
    return [];
  }
  const seen = new Set<string>();
  const places: RawPlace[] = [];
  for (const item of parsed.data.places) {
    const place = googlePlace.safeParse(item);
    if (!place.success || place.data.businessStatus === "CLOSED_PERMANENTLY" || seen.has(place.data.id)) {
      continue;
    }
    seen.add(place.data.id);
    const address = place.data.formattedAddress?.replace(/\s+/g, " ").trim().slice(0, 180) || null;
    places.push({
      id: place.data.id,
      name: place.data.displayName.text,
      latitude: place.data.location.latitude,
      longitude: place.data.location.longitude,
      openNow: place.data.currentOpeningHours?.openNow ?? assumeOpen,
      address,
    });
  }
  return places;
}

export function rankPlaces(places: readonly NearbyPlace[]): NearbyPlace[] {
  return [...places]
    .sort((left, right) => {
      if (left.openNow !== right.openNow) {
        return left.openNow ? -1 : 1;
      }
      if (left.durationSeconds !== right.durationSeconds) {
        return left.durationSeconds - right.durationSeconds;
      }
      if (left.distanceMeters !== right.distanceMeters) {
        return left.distanceMeters - right.distanceMeters;
      }
      if (left.id === right.id) {
        return 0;
      }
      return left.id < right.id ? -1 : 1;
    })
    .slice(0, 8);
}

export function parseNearbyResponse(input: unknown): NearbyPlace[] | null {
  const parsed = nearbyResponseSchema.safeParse(input);
  if (!parsed.success) {
    return null;
  }
  return rankPlaces(parsed.data.places);
}
