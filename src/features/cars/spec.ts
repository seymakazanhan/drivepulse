import {
  formatConsumption,
  formatHorsepower,
  formatPsiValue,
  formatRange,
  formatSeats,
  formatTrunk,
  labelTransmission,
} from "./labels";
import type { CarDetail } from "./types";

export type SpecKey = "power" | "fuel" | "range" | "transmission" | "seats" | "trunk" | "psi";

export type SpecItem = {
  key: SpecKey;
  label: string;
  value: string;
};

export const RENTAL_CONDITION =
  "Günlük ücret, seçtiğin gün sayısıyla çarpılır. Dolu ve geçmiş günler tarih adımında seçilemez.";

export function buildSpecItems(car: CarDetail): SpecItem[] {
  const fuel: SpecItem =
    car.fuelType === "electric"
      ? {
          key: "range",
          label: "Menzil",
          value: car.electricRangeKm == null ? "—" : formatRange(car.electricRangeKm),
        }
      : {
          key: "fuel",
          label: "Yakıt",
          value: car.fuelConsumptionLPer100km == null ? "—" : formatConsumption(car.fuelConsumptionLPer100km),
        };

  return [
    { key: "power", label: "Beygir", value: formatHorsepower(car.powerHp) },
    fuel,
    { key: "transmission", label: "Vites", value: labelTransmission(car.transmission) },
    { key: "seats", label: "Koltuk", value: formatSeats(car.seats) },
    { key: "trunk", label: "Bagaj", value: formatTrunk(car.trunkLiters) },
    { key: "psi", label: "Lastik", value: formatPsiValue(car.tirePressurePsi) },
  ];
}
