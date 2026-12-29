import type { BookingRow } from "../../services/database.types";
import { getSupabase, SupabaseConfigError } from "../../services/supabase";

import { bookingDraftSchema, type BookingDraft } from "./draft";
import { parseDriver, type DriverProfile } from "./driver";
import { BOOKING_AUTH, BOOKING_COUPON, BOOKING_LICENSE, BOOKING_SAVE_ERROR, DRIVER_ERROR, bookingFailure, isFriendlyCheckoutError } from "./errors";
import type { ExtraSelection } from "./extras";

export type ConfirmedBooking = {
  id: string;
  pnr: string;
  totalAmount: number;
};

function rethrow(error: unknown): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && isFriendlyCheckoutError(error.message)) {
    throw error;
  }
  throw new Error(bookingFailure(error));
}

export async function previewCoupon(code: string, rentalAmount: number, signal?: AbortSignal): Promise<{ discount: number; label: string }> {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,16}$/.test(normalized) || !Number.isFinite(rentalAmount) || rentalAmount <= 0) {
    throw new Error(BOOKING_COUPON);
  }
  try {
    const supabase = getSupabase();
    let query = supabase.rpc("preview_coupon", { target_code: normalized, rental_amount: rentalAmount });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(bookingFailure(error));
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row.discount !== "number" && typeof row.discount !== "string") {
      throw new Error(BOOKING_COUPON);
    }
    const discount = Number(row.discount);
    if (!Number.isFinite(discount) || discount < 0) {
      throw new Error(BOOKING_COUPON);
    }
    return { discount, label: typeof row.label === "string" && row.label.trim() ? row.label : "Kupon" };
  } catch (error) {
    rethrow(error);
  }
}

export async function fetchDriver(signal?: AbortSignal): Promise<DriverProfile | null> {
  try {
    const supabase = getSupabase();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (sessionError || !userId) {
      throw new Error(DRIVER_ERROR);
    }
    let query = supabase.from("profiles").select("full_name, phone, license_status, license_expires_on").eq("id", userId);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      console.warn("driver profile failed");
      throw new Error(DRIVER_ERROR);
    }
    if (!data) {
      return null;
    }
    return parseDriver(data);
  } catch (error) {
    rethrow(error);
  }
}

export async function createBooking(
  draft: BookingDraft,
  extras: ExtraSelection,
  otpTicket: string,
  couponCode?: string | null,
  signal?: AbortSignal,
): Promise<ConfirmedBooking> {
  try {
    const parsed = bookingDraftSchema.safeParse(draft);
    if (!parsed.success) {
      throw new Error(BOOKING_SAVE_ERROR);
    }

    const supabase = getSupabase();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session?.user.id) {
      throw new Error(BOOKING_AUTH);
    }

    let query = supabase.rpc("create_booking", {
      p_car_id: parsed.data.carId,
      p_starts_at: parsed.data.startsAt,
      p_ends_at: parsed.data.endsAt,
      p_full_coverage: extras.fullCoverage,
      p_extra_driver: extras.extraDriver,
      p_baby_seat: extras.babySeat,
      p_snow_chains: extras.snowChains,
      p_mini_damage: extras.miniDamage,
      p_coupon_code: couponCode?.trim() ? couponCode.trim().toUpperCase() : null,
      p_fulfillment: parsed.data.fulfillment,
      p_delivery_address: parsed.data.deliveryAddress,
      p_rental_terms_accepted: true,
      p_otp_ticket: otpTicket,
    });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(bookingFailure(error));
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object" || !("id" in row) || !("pnr" in row) || typeof row.id !== "string" || typeof row.pnr !== "string") {
      throw new Error(BOOKING_SAVE_ERROR);
    }
    return { id: row.id, pnr: row.pnr, totalAmount: Number("total_amount" in row ? row.total_amount : parsed.data.totalAmount) };
  } catch (error) {
    rethrow(error);
  }
}

export async function fetchBookingReceipt(pnr: string, signal?: AbortSignal): Promise<{
  pnr: string;
  brand: string;
  model: string;
  pickup: Date;
  dropoff: Date;
  total: number;
  fulfillment: "pickup" | "delivery";
  deliveryAddress: string | null;
} | null> {
  try {
    const supabase = getSupabase();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (sessionError || !userId) {
      throw new Error(BOOKING_SAVE_ERROR);
    }
    let query = supabase
      .from("bookings")
      .select("pnr, car_id, starts_at, ends_at, total_amount, fulfillment, delivery_address, payment_status")
      .eq("pnr", pnr)
      .eq("user_id", userId)
      .eq("payment_status", "paid");
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      throw new Error(BOOKING_SAVE_ERROR);
    }
    if (!data?.pnr || !data.car_id) {
      return null;
    }
    let carQuery = supabase.from("cars").select("brand, model").eq("id", data.car_id);
    if (signal) {
      carQuery = carQuery.abortSignal(signal);
    }
    const car = await carQuery.maybeSingle();
    if (car.error || !car.data) {
      return null;
    }
    const pickup = new Date(data.starts_at);
    const dropoff = new Date(data.ends_at);
    if (Number.isNaN(pickup.getTime()) || Number.isNaN(dropoff.getTime())) {
      return null;
    }
    return {
      pnr: data.pnr,
      brand: car.data.brand,
      model: car.data.model,
      pickup,
      dropoff,
      total: Number(data.total_amount),
      fulfillment: data.fulfillment === "delivery" ? "delivery" : "pickup",
      deliveryAddress: data.delivery_address,
    };
  } catch (error) {
    rethrow(error);
  }
}

export type { BookingRow };
