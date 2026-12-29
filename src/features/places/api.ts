import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import type { ServiceType } from "../../services/database.types";

import { isAbortError, isFriendlyPlacesError, PLACES_AUTH, PLACES_FAILED } from "./errors";
import type { Fix } from "./fix";
import { parseNearbyResponse, type NearbyPlace } from "./match";

function rethrow(error: unknown): never {
  if (error instanceof SupabaseConfigError || isAbortError(error)) {
    throw error;
  }
  if (error instanceof Error && isFriendlyPlacesError(error.message)) {
    throw error;
  }
  throw new Error(PLACES_FAILED);
}

async function messageFromInvoke(error: unknown): Promise<string> {
  if (isAbortError(error)) {
    const aborted = new Error("The operation was aborted.");
    aborted.name = "AbortError";
    throw aborted;
  }
  const context = typeof error === "object" && error != null && "context" in error ? (error as { context?: unknown }).context : null;
  if (context instanceof Response) {
    const payload = (await context.clone().json().catch(() => null)) as { error?: unknown } | null;
    if (payload && typeof payload.error === "string" && isFriendlyPlacesError(payload.error)) {
      return payload.error;
    }
    if (context.status === 401) {
      return PLACES_AUTH;
    }
  }
  return PLACES_FAILED;
}

export async function fetchNearby(input: { fix: Fix; serviceType: ServiceType; brand: string | null; signal?: AbortSignal }): Promise<NearbyPlace[]> {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.functions.invoke("nearby-places", {
      body: {
        latitude: input.fix.latitude,
        longitude: input.fix.longitude,
        serviceType: input.serviceType,
        ...(input.brand ? { brand: input.brand } : {}),
      },
      signal: input.signal,
      timeout: 12_000,
    });
    if (error) {
      throw new Error(await messageFromInvoke(error));
    }
    const places = parseNearbyResponse(data);
    if (!places) {
      throw new Error(PLACES_FAILED);
    }
    return places;
  } catch (error) {
    rethrow(error);
  }
}
