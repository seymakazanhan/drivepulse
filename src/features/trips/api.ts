import { z } from "zod";

import { getSupabase, SupabaseConfigError } from "../../services/supabase";

import { CANCEL_FAILED, CANCEL_REJECTED, cancelFailure, isFriendlyTripError, TRIPS_AUTH, TRIPS_LOAD_ERROR, tripFailure } from "./errors";
import { assembleTrips, tripsComplete, type TripRecord } from "./model";

const BOOKING_COLUMNS = "id, car_id, starts_at, ends_at, total_amount, status, payment_status, pnr, fulfillment, delivery_address";
const CAR_COLUMNS = "id, brand, model, recommended_tire_pressure_psi, image_urls";

function rethrow(error: unknown, fallback: string): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && isFriendlyTripError(error.message)) {
    throw error;
  }
  throw new Error(fallback);
}

export async function fetchTrips(signal?: AbortSignal): Promise<TripRecord[]> {
  try {
    const supabase = getSupabase();
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) {
      throw new Error(TRIPS_AUTH);
    }
    await supabase.rpc("sync_own_booking_status");
    let bookingsQuery = supabase
      .from("bookings")
      .select(BOOKING_COLUMNS)
      .eq("user_id", userId)
      .neq("payment_status", "pending")
      .order("starts_at", { ascending: false });
    if (signal) {
      bookingsQuery = bookingsQuery.abortSignal(signal);
    }
    const { data: bookings, error } = await bookingsQuery;
    if (error) {
      console.warn("bookings select failed", error.code);
      throw new Error(tripFailure(error));
    }
    const rows = bookings ?? [];
    const carIds = [...new Set(rows.map((row) => row.car_id))];
    if (carIds.length === 0) {
      return [];
    }
    let carsQuery = supabase.from("cars").select(CAR_COLUMNS).in("id", carIds);
    if (signal) {
      carsQuery = carsQuery.abortSignal(signal);
    }
    const { data: cars, error: carsError } = await carsQuery;
    if (carsError) {
      console.warn("booking cars select failed", carsError.code);
      throw new Error(tripFailure(carsError));
    }
    const trips = assembleTrips(rows, cars ?? []);
    if (!tripsComplete(rows, trips)) {
      throw new Error(TRIPS_LOAD_ERROR);
    }
    return trips;
  } catch (error) {
    rethrow(error, TRIPS_LOAD_ERROR);
  }
}

export async function cancelTrip(bookingId: string, signal?: AbortSignal): Promise<void> {
  try {
    const parsed = z.string().uuid().safeParse(bookingId);
    if (!parsed.success) {
      throw new Error(CANCEL_REJECTED);
    }
    const supabase = getSupabase();
    let query = supabase
      .from("bookings")
      .update({ status: "cancelled" })
      .eq("id", parsed.data)
      .eq("status", "active")
      .gt("starts_at", new Date().toISOString())
      .select("id, status");
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      console.warn("booking cancel failed", error.code);
      throw new Error(cancelFailure(error));
    }
    if (!data || data.status !== "cancelled") {
      throw new Error(CANCEL_REJECTED);
    }
  } catch (error) {
    rethrow(error, CANCEL_FAILED);
  }
}
