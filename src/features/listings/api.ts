import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import type { ListingStatus } from "../../services/database.types";
import { parseCarId } from "../cars/ids";
import type { CarDraft } from "../admin/schema";

import { LISTING_AUTH, LISTING_DELETE_BLOCKED, LISTING_LOAD_ERROR, LISTING_SAVE_ERROR } from "./errors";
import { carWritePayload, draftFromCarRow } from "./payload";

export type OwnListing = CarDraft & {
  id: string;
  listingStatus: ListingStatus;
  listingNote: string | null;
};

const LISTING_COLUMNS =
  "id, brand, model, year, category, daily_price, fuel_type, transmission, recommended_tire_pressure_psi, engine_type, image_urls, power_hp, fuel_consumption_l_per_100km, electric_range_km, seats, trunk_liters, listing_status, listing_note, owner_id";

function rethrow(error: unknown, fallback: string): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && (error.message === fallback || error.message === LISTING_AUTH || error.message === LISTING_DELETE_BLOCKED)) {
    throw error;
  }
  throw new Error(fallback);
}

async function requireUserId(): Promise<string> {
  const { data, error } = await getSupabase().auth.getSession();
  const userId = data.session?.user.id;
  if (error || !userId) {
    throw new Error(LISTING_AUTH);
  }
  return userId;
}

function toListing(row: {
  id: string;
  brand: string;
  model: string;
  year: number;
  category: CarDraft["category"];
  daily_price: number;
  fuel_type: CarDraft["fuelType"];
  transmission: CarDraft["transmission"];
  recommended_tire_pressure_psi: number;
  engine_type: string;
  image_urls: string[];
  power_hp: number;
  fuel_consumption_l_per_100km: number | null;
  electric_range_km: number | null;
  seats: number;
  trunk_liters: number;
  listing_status: ListingStatus;
  listing_note: string | null;
}): OwnListing {
  return {
    id: row.id,
    ...draftFromCarRow(row),
    listingStatus: row.listing_status,
    listingNote: row.listing_note,
  };
}

export async function fetchOwnListings(signal?: AbortSignal): Promise<OwnListing[]> {
  try {
    const userId = await requireUserId();
    const supabase = getSupabase();
    let query = supabase.from("cars").select(LISTING_COLUMNS).eq("owner_id", userId).order("updated_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(LISTING_LOAD_ERROR);
    }
    return (data ?? []).map((row) => toListing(row));
  } catch (error) {
    rethrow(error, LISTING_LOAD_ERROR);
  }
}

export async function fetchOwnListing(carId: string, signal?: AbortSignal): Promise<OwnListing | null> {
  if (!parseCarId(carId)) {
    return null;
  }
  try {
    const userId = await requireUserId();
    const supabase = getSupabase();
    let query = supabase.from("cars").select(LISTING_COLUMNS).eq("id", carId).eq("owner_id", userId);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      throw new Error(LISTING_LOAD_ERROR);
    }
    return data ? toListing(data) : null;
  } catch (error) {
    rethrow(error, LISTING_LOAD_ERROR);
  }
}

export async function saveOwnListing(draft: CarDraft, carId?: string): Promise<void> {
  try {
    const userId = await requireUserId();
    const payload = {
      ...carWritePayload(draft),
      owner_id: userId,
      listing_status: "pending" as const,
      listing_note: null,
    };
    const supabase = getSupabase();
    const result = carId
      ? await supabase.from("cars").update(payload).eq("id", carId).eq("owner_id", userId)
      : await supabase.from("cars").insert(payload);
    if (result.error) {
      throw new Error(LISTING_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, LISTING_SAVE_ERROR);
  }
}

export async function saveOwnListings(drafts: CarDraft[]): Promise<number> {
  try {
    const userId = await requireUserId();
    if (drafts.length < 1) {
      throw new Error(LISTING_SAVE_ERROR);
    }
    const payload = drafts.map((draft) => ({
      ...carWritePayload(draft),
      owner_id: userId,
      listing_status: "pending" as const,
      listing_note: null,
    }));
    const { error } = await getSupabase().from("cars").insert(payload);
    if (error) {
      throw new Error(LISTING_SAVE_ERROR);
    }
    return payload.length;
  } catch (error) {
    rethrow(error, LISTING_SAVE_ERROR);
  }
}

export async function pauseOwnListing(carId: string): Promise<void> {
  try {
    const userId = await requireUserId();
    const { error } = await getSupabase().from("cars").update({ listing_status: "paused" }).eq("id", carId).eq("owner_id", userId);
    if (error) {
      throw new Error(LISTING_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, LISTING_SAVE_ERROR);
  }
}

export async function resumeOwnListing(carId: string): Promise<void> {
  try {
    const userId = await requireUserId();
    const { error } = await getSupabase()
      .from("cars")
      .update({ listing_status: "pending", listing_note: null })
      .eq("id", carId)
      .eq("owner_id", userId);
    if (error) {
      throw new Error(LISTING_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, LISTING_SAVE_ERROR);
  }
}

export async function deleteOwnListing(carId: string): Promise<void> {
  try {
    const userId = await requireUserId();
    const { error } = await getSupabase().from("cars").delete().eq("id", carId).eq("owner_id", userId);
    if (error) {
      throw new Error(error.code === "23503" ? LISTING_DELETE_BLOCKED : LISTING_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, LISTING_SAVE_ERROR);
  }
}
