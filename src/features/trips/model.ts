import { z } from "zod";

import type { BookingStatus } from "../../services/database.types";

export const MECHANIC_SHORTCUT = "Bu araç için AI Arıza Tercümanını başlat";

export type TripTab = "active" | "past" | "cancelled";
export type TripPhase = "renting" | "upcoming" | "ended" | "completed" | "cancelled";

export type TripRecord = {
  id: string;
  carId: string;
  brand: string;
  model: string;
  psi: number;
  imageUrl: string | null;
  pnr: string | null;
  startsAt: Date;
  endsAt: Date;
  total: number;
  status: BookingStatus;
  fulfillment: "pickup" | "delivery";
  deliveryAddress: string | null;
};

export type DecoratedTrip = TripRecord & { phase: TripPhase };

const bookingRow = z.object({
  id: z.string().uuid(),
  car_id: z.string().uuid(),
  starts_at: z.string().min(1),
  ends_at: z.string().min(1),
  total_amount: z.coerce.number().finite().nonnegative(),
  status: z.enum(["active", "completed", "cancelled"]),
  pnr: z.string().nullable(),
  fulfillment: z.enum(["pickup", "delivery"]).optional(),
  delivery_address: z.string().nullable().optional(),
});

const carRow = z.object({
  id: z.string().uuid(),
  brand: z.string().trim().min(1).max(40),
  model: z.string().trim().min(1).max(40),
  recommended_tire_pressure_psi: z.coerce.number().finite().gte(28).lte(50),
  image_urls: z.array(z.string()),
});

export function tripPhase(trip: Pick<TripRecord, "status" | "startsAt" | "endsAt">, now: Date): TripPhase {
  if (trip.status === "cancelled") {
    return "cancelled";
  }
  if (trip.status === "completed") {
    return "completed";
  }
  if (trip.endsAt.getTime() <= now.getTime()) {
    return "ended";
  }
  if (trip.startsAt.getTime() <= now.getTime()) {
    return "renting";
  }
  return "upcoming";
}

export function tripTab(phase: TripPhase): TripTab {
  if (phase === "cancelled") {
    return "cancelled";
  }
  if (phase === "renting" || phase === "upcoming") {
    return "active";
  }
  return "past";
}

export function canCancel(phase: TripPhase): boolean {
  return phase === "upcoming";
}

export function canOpenMechanic(phase: TripPhase): boolean {
  return phase === "renting";
}

export function phaseLabel(phase: TripPhase): string {
  switch (phase) {
    case "renting":
      return "Kiralamadasın";
    case "upcoming":
      return "Henüz başlamadı";
    case "ended":
      return "Süre doldu";
    case "completed":
      return "Tamamlandı";
    case "cancelled":
      return "İptal edildi";
  }
}

export function emptyTrips(tab: TripTab): string {
  switch (tab) {
    case "active":
      return "Şu an aktif bir kiralaman yok.";
    case "past":
      return "Henüz tamamlanmış bir yolculuğun yok.";
    case "cancelled":
      return "İptal edilmiş rezervasyonun yok.";
  }
}

export function decorateTrip(trip: TripRecord, now: Date): DecoratedTrip {
  return { ...trip, phase: tripPhase(trip, now) };
}

export function tripsForTab(trips: readonly DecoratedTrip[], tab: TripTab): DecoratedTrip[] {
  return trips
    .filter((trip) => tripTab(trip.phase) === tab)
    .sort((left, right) => {
      if (tab === "active") {
        if (left.phase !== right.phase) {
          return left.phase === "renting" ? -1 : 1;
        }
        return left.startsAt.getTime() - right.startsAt.getTime();
      }
      if (tab === "past") {
        return right.endsAt.getTime() - left.endsAt.getTime();
      }
      return right.startsAt.getTime() - left.startsAt.getTime();
    });
}

export function formatPsiParam(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function mechanicRoute(trip: TripRecord) {
  return {
    pathname: "/ai-mechanic" as const,
    params: {
      brand: trip.brand,
      model: trip.model,
      psi: formatPsiParam(trip.psi),
      carId: trip.carId,
      bookingId: trip.id,
    },
  };
}

function instant(value: string): Date | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

export function assembleTrips(bookings: unknown, cars: unknown): TripRecord[] {
  const parsedBookings = z.array(bookingRow).safeParse(bookings);
  const parsedCars = z.array(carRow).safeParse(cars);
  if (!parsedBookings.success || !parsedCars.success) {
    return [];
  }
  const byId = new Map(parsedCars.data.map((car) => [car.id, car]));
  const trips: TripRecord[] = [];
  for (const row of parsedBookings.data) {
    const car = byId.get(row.car_id);
    const startsAt = instant(row.starts_at);
    const endsAt = instant(row.ends_at);
    if (!car || !startsAt || !endsAt || endsAt.getTime() <= startsAt.getTime()) {
      return [];
    }
    const imageUrl = car.image_urls.find((url) => url.trim().length > 0)?.trim() ?? null;
    trips.push({
      id: row.id,
      carId: car.id,
      brand: car.brand,
      model: car.model,
      psi: car.recommended_tire_pressure_psi,
      imageUrl,
      pnr: row.pnr,
      startsAt,
      endsAt,
      total: row.total_amount,
      status: row.status,
      fulfillment: row.fulfillment === "delivery" ? "delivery" : "pickup",
      deliveryAddress: row.delivery_address ?? null,
    });
  }
  return trips;
}

export function tripsComplete(bookings: unknown, assembled: TripRecord[]): boolean {
  const parsed = z.array(bookingRow).safeParse(bookings);
  return parsed.success && parsed.data.length === assembled.length;
}
