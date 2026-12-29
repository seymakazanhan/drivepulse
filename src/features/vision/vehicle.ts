import { z } from "zod";

import { labelFuel, labelTransmission } from "../cars/labels";
import type { MechanicContext } from "../diagnostics/context";
import type { FuelType, Transmission } from "../../services/database.types";
import { canOpenMechanic, decorateTrip, type TripRecord } from "../trips/model";

export type VehicleFacts = {
  carId: string;
  bookingId: string;
  brand: string;
  model: string;
  year: number;
  fuelType: FuelType;
  transmission: Transmission;
  engineType: string;
  psi: number;
  powerHp: number;
};

const vehicleRow = z.object({
  id: z.string().uuid(),
  brand: z.string().trim().min(1).max(40),
  model: z.string().trim().min(1).max(40),
  year: z.coerce.number().int().gte(2015).lte(2030),
  fuel_type: z.enum(["gasoline", "diesel", "hybrid", "electric"]),
  transmission: z.enum(["automatic", "manual"]),
  recommended_tire_pressure_psi: z.coerce.number().finite().gte(28).lte(50),
  engine_type: z.string().trim().min(1).max(80),
  power_hp: z.coerce.number().int().gte(40).lte(1200),
});

export type RentalChoice =
  | { status: "ready"; trip: TripRecord }
  | { status: "idle" }
  | { status: "mismatch" };

export function psiToken(psi: number): string {
  const text = Number.isInteger(psi) ? String(psi) : psi.toFixed(1);
  return `${text} PSI`;
}

export function parseVehicleRow(row: unknown, bookingId: string): VehicleFacts | null {
  const booking = z.string().uuid().safeParse(bookingId);
  const parsed = vehicleRow.safeParse(row);
  if (!booking.success || !parsed.success) {
    return null;
  }
  return {
    carId: parsed.data.id,
    bookingId: booking.data,
    brand: parsed.data.brand,
    model: parsed.data.model,
    year: parsed.data.year,
    fuelType: parsed.data.fuel_type,
    transmission: parsed.data.transmission,
    engineType: parsed.data.engine_type,
    psi: parsed.data.recommended_tire_pressure_psi,
    powerHp: parsed.data.power_hp,
  };
}

export function selectRental(trips: readonly TripRecord[], now: Date, context: MechanicContext | null): RentalChoice {
  const renting = trips
    .map((trip) => decorateTrip(trip, now))
    .filter((trip) => canOpenMechanic(trip.phase))
    .sort((left, right) => right.startsAt.getTime() - left.startsAt.getTime());
  if (!context) {
    const trip = renting[0];
    return trip ? { status: "ready", trip } : { status: "idle" };
  }
  const match = renting.find((trip) => trip.id === context.bookingId && trip.carId === context.carId);
  return match ? { status: "ready", trip: match } : { status: "mismatch" };
}

export function diagnosisPrompt(vehicle: VehicleFacts): string {
  const pressure = psiToken(vehicle.psi);
  return [
    "Sakin bir ikaz tercümanısın. Kullanıcı yolda ve tedirgin.",
    "Fotoğraftaki yanan gösterge ışığını tanı.",
    `Araç ${vehicle.brand} ${vehicle.model}, ${vehicle.year} model.`,
    `Motor tipi ${vehicle.engineType}. Yakıt ${labelFuel(vehicle.fuelType)}. Vites ${labelTransmission(vehicle.transmission)}. Güç ${vehicle.powerHp} beygir.`,
    `Bu aracın tavsiye edilen lastik basıncı ${pressure}. Lastikle ilgili uyarıda mutlaka bu değeri kullan; başka bir PSI yazma.`,
    "explanation ve immediate_action sade Türkçe, en fazla iki kısa cümle olsun. Arıza kodu veya sensör adı kullanma.",
    "urgency yalnız low, medium veya critical olsun. low güvenli sürüş, medium bugün ilgilen, critical hemen dur.",
    "needed_service_type yalnız gas_station, tire_shop, mechanic veya tow_truck olsun.",
    "Işık seçilemiyorsa light_name Tanımlanamadı, urgency low olsun ve yeniden net çekmesini söyle.",
  ].join(" ");
}
