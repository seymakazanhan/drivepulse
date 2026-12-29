import type { CarCategory, FuelType, Transmission } from "../../services/database.types";

const categoryLabels: Record<CarCategory, string> = {
  economic: "Ekonomik",
  suv: "SUV",
  luxury: "Lüks",
  electric: "Elektrikli",
};

const fuelLabels: Record<FuelType, string> = {
  gasoline: "Benzin",
  diesel: "Dizel",
  hybrid: "Hibrit",
  electric: "Elektrik",
};

const transmissionLabels: Record<Transmission, string> = {
  automatic: "Otomatik",
  manual: "Manuel",
};

export function labelCategory(category: CarCategory): string {
  return categoryLabels[category];
}

export function labelFuel(fuel: FuelType): string {
  return fuelLabels[fuel];
}

export function labelTransmission(transmission: Transmission): string {
  return transmissionLabels[transmission];
}

export function formatPrice(value: number): string {
  const amount = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(value);
  return `${amount} TL`;
}

export function formatDailyPrice(value: number): string {
  return `${formatPrice(value)} / gün`;
}

export function formatPsi(value: number): string {
  return `Lastik ${formatPsiValue(value)}`;
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1,
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatHorsepower(value: number): string {
  return `${formatAmount(value)} bg`;
}

export function formatConsumption(value: number): string {
  return `${formatAmount(value)} L/100 km`;
}

export function formatRange(value: number): string {
  return `${formatAmount(value)} km menzil`;
}

export function formatSeats(value: number): string {
  return `${value} koltuk`;
}

export function formatTrunk(value: number): string {
  return `${formatAmount(value)} L`;
}

export function formatPsiValue(value: number): string {
  return `${formatAmount(value)} PSI`;
}
