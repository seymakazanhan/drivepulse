import type { CarCategory, FuelType, Transmission } from "../../services/database.types";

import type { CarSummary } from "./types";

export const PRICE_FLOOR = 1500;
export const PRICE_CEILING = 9000;
export const PRICE_STEP = 50;
export const SEARCH_DEBOUNCE_MS = 300;

export type CategoryFilter = "all" | CarCategory;
export type TransmissionFilter = "all" | Transmission;
export type FuelFilter = "all" | FuelType;

export type StationFilter = "all" | "istanbul-merkez" | "sabiha" | "ist-havalimani" | "esenboga";

export type CatalogFilters = {
  category: CategoryFilter;
  query: string;
  minPrice: number;
  maxPrice: number;
  transmission: TransmissionFilter;
  fuel: FuelFilter;
  pickupStation?: StationFilter;
  returnStation?: StationFilter;
  busyIds?: ReadonlySet<string>;
};

export function foldSearch(value: string): string {
  return value.replaceAll("İ", "i").replaceAll("I", "i").replaceAll("ı", "i").toLowerCase();
}

export function hasDetailFilters(
  filters: Pick<CatalogFilters, "minPrice" | "maxPrice" | "transmission" | "fuel"> &
    Partial<Pick<CatalogFilters, "pickupStation" | "returnStation">>,
): boolean {
  return (
    filters.minPrice !== PRICE_FLOOR ||
    filters.maxPrice !== PRICE_CEILING ||
    filters.transmission !== "all" ||
    filters.fuel !== "all" ||
    (filters.pickupStation !== undefined && filters.pickupStation !== "all") ||
    (filters.returnStation !== undefined && filters.returnStation !== "all")
  );
}

export function filterCars(cars: CarSummary[], filters: CatalogFilters): CarSummary[] {
  const query = foldSearch(filters.query.trim());
  const low = Math.min(filters.minPrice, filters.maxPrice);
  const high = Math.max(filters.minPrice, filters.maxPrice);

  return cars.filter((car) => {
    if (filters.category !== "all" && car.category !== filters.category) {
      return false;
    }
    if (car.dailyPrice < low || car.dailyPrice > high) {
      return false;
    }
    if (filters.transmission !== "all" && car.transmission !== filters.transmission) {
      return false;
    }
    if (filters.fuel !== "all" && car.fuelType !== filters.fuel) {
      return false;
    }
    const pickup = filters.pickupStation ?? "all";
    const dropoff = filters.returnStation ?? "all";
    const station = pickup !== "all" ? pickup : dropoff;
    if (station !== "all" && car.station !== station) {
      return false;
    }
    if (filters.busyIds?.has(car.id)) {
      return false;
    }
    if (!query) {
      return true;
    }
    const name = foldSearch(`${car.brand} ${car.model}`);
    return name.includes(query);
  });
}
