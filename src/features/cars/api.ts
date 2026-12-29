import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import type { CarRow } from "../../services/database.types";

import { isStationId } from "../rental/terms";

import { parseCarId } from "./ids";
import type { CarDetail, CarSummary } from "./types";

const CAR_COLUMNS =
  "id, brand, model, year, category, daily_price, fuel_type, transmission, recommended_tire_pressure_psi, engine_type, image_urls, home_station";

const DETAIL_COLUMNS =
  `${CAR_COLUMNS}, power_hp, fuel_consumption_l_per_100km, electric_range_km, seats, trunk_liters`;

export const CAR_LIST_ERROR = "Araç listesi şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const CAR_DETAIL_ERROR = "Araç detayı şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const CAR_DETAIL_MISSING = "Bu araç şu an listede yok. Ana sayfadan başka bir araç seç.";
export const FAVORITES_LOAD_ERROR = "Favoriler şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const FAVORITE_SAVE_ERROR = "Favori kaydedilemedi. Bağlantını kontrol edip yeniden dene.";

type CatalogRow = Pick<
  CarRow,
  | "id"
  | "brand"
  | "model"
  | "year"
  | "category"
  | "daily_price"
  | "fuel_type"
  | "transmission"
  | "recommended_tire_pressure_psi"
  | "engine_type"
  | "image_urls"
  | "home_station"
>;

type DetailRow = CatalogRow &
  Pick<CarRow, "power_hp" | "fuel_consumption_l_per_100km" | "electric_range_km" | "seats" | "trunk_liters">;

function imageUrls(value: string[]): string[] {
  return value.filter((url) => url.trim().length > 0);
}

function toSummary(row: CatalogRow): CarSummary {
  const urls = imageUrls(row.image_urls);
  return {
    id: row.id,
    brand: row.brand,
    model: row.model,
    year: row.year,
    category: row.category,
    dailyPrice: Number(row.daily_price),
    fuelType: row.fuel_type,
    transmission: row.transmission,
    tirePressurePsi: Number(row.recommended_tire_pressure_psi),
    engineType: row.engine_type,
    imageUrl: urls[0] ?? null,
    station: isStationId(row.home_station) ? row.home_station : "istanbul-merkez",
  };
}

function toDetail(row: DetailRow): CarDetail {
  const summary = toSummary(row);
  return {
    ...summary,
    imageUrls: imageUrls(row.image_urls),
    powerHp: Number(row.power_hp),
    fuelConsumptionLPer100km:
      row.fuel_consumption_l_per_100km == null ? null : Number(row.fuel_consumption_l_per_100km),
    electricRangeKm: row.electric_range_km == null ? null : Number(row.electric_range_km),
    seats: Number(row.seats),
    trunkLiters: Number(row.trunk_liters),
  };
}

function rethrow(error: unknown, friendly: string): never {
  if (error instanceof SupabaseConfigError) {
    throw error;
  }
  if (error instanceof Error && error.name === "AbortError") {
    throw error;
  }
  if (error instanceof Error && error.message === friendly) {
    throw error;
  }
  throw new Error(friendly);
}

export async function fetchCarCatalog(signal?: AbortSignal): Promise<CarSummary[]> {
  try {
    const supabase = getSupabase();
    let query = supabase.from("cars").select(CAR_COLUMNS).eq("listing_status", "approved").order("daily_price", { ascending: true });
    if (signal) {
      query = query.abortSignal(signal);
    }

    const { data, error } = await query;
    if (error) {
      console.warn("cars select failed", error.message);
      throw new Error(CAR_LIST_ERROR);
    }

    return (data ?? []).map((row) => toSummary(row));
  } catch (error) {
    rethrow(error, CAR_LIST_ERROR);
  }
}

export async function fetchCarDetail(carId: string, signal?: AbortSignal): Promise<CarDetail | null> {
  if (!parseCarId(carId)) {
    return null;
  }

  try {
    const supabase = getSupabase();
    let query = supabase.from("cars").select(DETAIL_COLUMNS).eq("id", carId).eq("listing_status", "approved");
    if (signal) {
      query = query.abortSignal(signal);
    }

    const { data, error } = await query.maybeSingle();
    if (error) {
      console.warn("car detail failed", error.message);
      throw new Error(CAR_DETAIL_ERROR);
    }
    return data ? toDetail(data) : null;
  } catch (error) {
    rethrow(error, CAR_DETAIL_ERROR);
  }
}

export async function fetchFavoriteCarIds(userId: string, signal?: AbortSignal): Promise<string[]> {
  if (!parseCarId(userId)) {
    throw new Error(FAVORITES_LOAD_ERROR);
  }

  try {
    const supabase = getSupabase();
    let query = supabase
      .from("favorites")
      .select("car_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }

    const { data, error } = await query;
    if (error) {
      console.warn("favorites select failed", error.message);
      throw new Error(FAVORITES_LOAD_ERROR);
    }
    return (data ?? []).map((row) => row.car_id);
  } catch (error) {
    rethrow(error, FAVORITES_LOAD_ERROR);
  }
}

export async function fetchFavoriteCars(userId: string, signal?: AbortSignal): Promise<CarSummary[]> {
  const orderedIds = await fetchFavoriteCarIds(userId, signal);
  if (orderedIds.length === 0) {
    return [];
  }

  try {
    const supabase = getSupabase();
    let query = supabase.from("cars").select(CAR_COLUMNS).eq("listing_status", "approved").in("id", orderedIds);
    if (signal) {
      query = query.abortSignal(signal);
    }

    const { data, error } = await query;
    if (error) {
      console.warn("favorite cars select failed", error.message);
      throw new Error(FAVORITES_LOAD_ERROR);
    }

    const byId = new Map((data ?? []).map((row) => [row.id, toSummary(row)]));
    return orderedIds.flatMap((id) => {
      const car = byId.get(id);
      return car ? [car] : [];
    });
  } catch (error) {
    rethrow(error, FAVORITES_LOAD_ERROR);
  }
}

function assertFavoriteIds(userId: string, carId: string) {
  if (!parseCarId(userId) || !parseCarId(carId)) {
    throw new Error(FAVORITE_SAVE_ERROR);
  }
}

export async function addFavorite(userId: string, carId: string): Promise<void> {
  assertFavoriteIds(userId, carId);
  try {
    const { error } = await getSupabase()
      .from("favorites")
      .upsert({ user_id: userId, car_id: carId }, { onConflict: "user_id,car_id" });
    if (error) {
      console.warn("favorite upsert failed", error.message);
      throw new Error(FAVORITE_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, FAVORITE_SAVE_ERROR);
  }
}

export async function removeFavorite(userId: string, carId: string): Promise<void> {
  assertFavoriteIds(userId, carId);
  try {
    const { error } = await getSupabase().from("favorites").delete().eq("user_id", userId).eq("car_id", carId);
    if (error) {
      console.warn("favorite delete failed", error.message);
      throw new Error(FAVORITE_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, FAVORITE_SAVE_ERROR);
  }
}
