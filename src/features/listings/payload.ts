import { carDraftSchema, type CarDraft } from "../admin/schema";

export function splitImageUrls(value: string): string[] {
  return value
    .split(/\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function carWritePayload(draft: CarDraft) {
  const parsed = carDraftSchema.parse(draft);
  const electric = parsed.category === "electric";
  return {
    brand: parsed.brand,
    model: parsed.model,
    year: parsed.year,
    category: parsed.category,
    daily_price: parsed.dailyPrice,
    fuel_type: electric ? "electric" : parsed.fuelType,
    transmission: parsed.transmission,
    recommended_tire_pressure_psi: parsed.tirePressurePsi,
    engine_type: parsed.engineType,
    image_urls: splitImageUrls(parsed.imageUrls),
    power_hp: parsed.powerHp,
    fuel_consumption_l_per_100km: electric ? null : Number(parsed.fuelConsumption),
    electric_range_km: electric ? Number(parsed.electricRange) : null,
    seats: parsed.seats,
    trunk_liters: parsed.trunkLiters,
  };
}

export function draftFromCarRow(row: {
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
}): CarDraft {
  return {
    brand: row.brand,
    model: row.model,
    year: Number(row.year),
    category: row.category,
    dailyPrice: Number(row.daily_price),
    fuelType: row.fuel_type,
    transmission: row.transmission,
    tirePressurePsi: Number(row.recommended_tire_pressure_psi),
    engineType: row.engine_type,
    imageUrls: row.image_urls.join("\n"),
    powerHp: Number(row.power_hp),
    fuelConsumption: row.fuel_consumption_l_per_100km == null ? "" : String(row.fuel_consumption_l_per_100km),
    electricRange: row.electric_range_km == null ? "" : String(row.electric_range_km),
    seats: Number(row.seats),
    trunkLiters: Number(row.trunk_liters),
  };
}
