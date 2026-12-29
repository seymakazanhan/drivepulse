import type { CarCategory, FuelType, Transmission } from "../../services/database.types";

export type CarSummary = {
  id: string;
  brand: string;
  model: string;
  year: number;
  category: CarCategory;
  dailyPrice: number;
  fuelType: FuelType;
  transmission: Transmission;
  tirePressurePsi: number;
  engineType: string;
  imageUrl: string | null;
  station?: "istanbul-merkez" | "sabiha" | "ist-havalimani" | "esenboga";
};

export type CarDetail = CarSummary & {
  imageUrls: string[];
  powerHp: number;
  fuelConsumptionLPer100km: number | null;
  electricRangeKm: number | null;
  seats: number;
  trunkLiters: number;
};
