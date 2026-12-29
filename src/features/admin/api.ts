import { z } from "zod";

import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import type { BookingStatus, CarCategory, FuelType, KpsVerificationStatus, LicenseStatus, ListingStatus, ProfileRole, SupportStatus, Transmission } from "../../services/database.types";
import { carWritePayload, draftFromCarRow } from "../listings/payload";

import { fetchIdentityPreviews, fetchIdentityStatus } from "../account/identityApi";
import { maskBelgeNo } from "../kps/tcKimlik";
import type { KpsStatus } from "../kps/service";

import { ADMIN_DENIED, ADMIN_LICENSE_PHOTO, ADMIN_LISTING_NOTE, ADMIN_LOAD_ERROR, ADMIN_SAVE_ERROR } from "./errors";
import { parseProfileRole } from "./roles";
import { type CarDraft } from "./schema";

export type AdminProfile = {
  id: string;
  fullName: string | null;
  phone: string | null;
  licenseStatus: LicenseStatus;
  licenseSerial: string | null;
  licenseExpiresOn: string | null;
  maskedTc: string | null;
  maskedBelge: string | null;
  kpsStatus: KpsStatus;
  role: ProfileRole;
};

export type AdminLicenseReview = AdminProfile & {
  licensePhotoUri: string | null;
  licenseBackUri: string | null;
  idPhotoUri: string | null;
};

export type AdminSupport = {
  id: string;
  userId: string;
  body: string;
  status: SupportStatus;
  adminReply: string | null;
  createdAt: string;
};

export type AdminBooking = {
  id: string;
  userId: string;
  carId: string;
  startsAt: string;
  endsAt: string;
  totalAmount: number;
  status: BookingStatus;
  pnr: string | null;
  fulfillment: "pickup" | "delivery";
  deliveryAddress: string | null;
};

export type AdminCar = CarDraft & {
  id: string;
  ownerId: string | null;
  listingStatus: ListingStatus;
};

export type AdminListing = AdminCar & {
  ownerName: string | null;
};

const profileRow = z.object({
  id: z.string().uuid(),
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
  license_status: z.enum(["missing", "pending", "valid", "expired"]),
  license_serial: z.string().nullable(),
  license_expires_on: z.string().nullable(),
  masked_tc: z.string().nullable().optional(),
  kps_verification_status: z.enum(["PENDING", "VERIFIED", "REJECTED", "ERROR"]).optional(),
  role: z.enum(["user", "staff", "admin", "super_admin"]),
});

function rethrow(error: unknown, fallback: string): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && (error.message === ADMIN_DENIED || error.message === ADMIN_LICENSE_PHOTO || error.message === ADMIN_LISTING_NOTE || error.message === fallback)) {
    throw error;
  }
  throw new Error(fallback);
}

export async function fetchOwnRole(signal?: AbortSignal): Promise<ProfileRole> {
  try {
    const supabase = getSupabase();
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) {
      return "user";
    }
    let query = supabase.from("profiles").select("role").eq("id", userId);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      throw new Error(ADMIN_LOAD_ERROR);
    }
    return parseProfileRole(data?.role);
  } catch (error) {
    rethrow(error, ADMIN_LOAD_ERROR);
  }
}

export async function fetchAdminProfiles(signal?: AbortSignal): Promise<AdminProfile[]> {
  try {
    const supabase = getSupabase();
    let query = supabase.rpc("admin_profile_directory");
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(error.code === "42501" ? ADMIN_DENIED : ADMIN_LOAD_ERROR);
    }
    return (data ?? []).flatMap((row) => {
      const parsed = profileRow.safeParse(row);
      if (!parsed.success) {
        return [];
      }
      return [
        {
          id: parsed.data.id,
          fullName: parsed.data.full_name,
          phone: parsed.data.phone,
          licenseStatus: parsed.data.license_status,
          licenseSerial: parsed.data.license_serial,
          licenseExpiresOn: parsed.data.license_expires_on,
          maskedTc: parsed.data.masked_tc ?? null,
          maskedBelge: maskBelgeNo(parsed.data.license_serial),
          kpsStatus: (parsed.data.kps_verification_status ?? "PENDING") as KpsVerificationStatus,
          role: parsed.data.role,
        },
      ];
    });
  } catch (error) {
    rethrow(error, ADMIN_LOAD_ERROR);
  }
}

export async function fetchAdminLicenseReviews(signal?: AbortSignal): Promise<AdminLicenseReview[]> {
  try {
    const profiles = (await fetchAdminProfiles(signal)).filter(
      (item) => item.licenseStatus === "pending" || item.licenseStatus === "expired",
    );
    if (profiles.length === 0) {
      return [];
    }
    const reviews: AdminLicenseReview[] = [];
    for (const item of profiles) {
      const previews = await fetchIdentityPreviews(item.id, signal);
      reviews.push({
        ...item,
        licensePhotoUri: previews.license_front ?? null,
        licenseBackUri: previews.license_back ?? null,
        idPhotoUri: previews.id_photo ?? null,
      });
    }
    return reviews;
  } catch (error) {
    rethrow(error, ADMIN_LOAD_ERROR);
  }
}

export async function setLicenseStatus(userId: string, status: "valid" | "missing"): Promise<void> {
  try {
    const supabase = getSupabase();
    if (status === "valid") {
      const kinds = await fetchIdentityStatus(userId);
      const photo = await supabase.from("license_documents").select("user_id").eq("user_id", userId).maybeSingle();
      if (photo.error) {
        throw new Error(ADMIN_SAVE_ERROR);
      }
      if (!photo.data && !kinds.includes("license_front")) {
        throw new Error(ADMIN_LICENSE_PHOTO);
      }
    }
    const { error } = await supabase.from("profiles").update({ license_status: status }).eq("id", userId);
    if (error) {
      throw new Error(ADMIN_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, ADMIN_SAVE_ERROR);
  }
}

export async function fetchAdminCars(signal?: AbortSignal): Promise<AdminCar[]> {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from("cars")
      .select(
        "id, brand, model, year, category, daily_price, fuel_type, transmission, recommended_tire_pressure_psi, engine_type, image_urls, power_hp, fuel_consumption_l_per_100km, electric_range_km, seats, trunk_liters, owner_id, listing_status",
      )
      .order("brand", { ascending: true });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(ADMIN_LOAD_ERROR);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      ...draftFromCarRow({
        brand: row.brand,
        model: row.model,
        year: Number(row.year),
        category: row.category as CarCategory,
        daily_price: Number(row.daily_price),
        fuel_type: row.fuel_type as FuelType,
        transmission: row.transmission as Transmission,
        recommended_tire_pressure_psi: Number(row.recommended_tire_pressure_psi),
        engine_type: row.engine_type,
        image_urls: row.image_urls,
        power_hp: Number(row.power_hp),
        fuel_consumption_l_per_100km: row.fuel_consumption_l_per_100km,
        electric_range_km: row.electric_range_km,
        seats: Number(row.seats),
        trunk_liters: Number(row.trunk_liters),
      }),
      ownerId: row.owner_id,
      listingStatus: row.listing_status as ListingStatus,
    }));
  } catch (error) {
    rethrow(error, ADMIN_LOAD_ERROR);
  }
}

export async function fetchAdminListings(signal?: AbortSignal): Promise<AdminListing[]> {
  try {
    const cars = (await fetchAdminCars(signal)).filter((car) => car.ownerId && car.listingStatus === "pending");
    if (cars.length === 0) {
      return [];
    }
    const supabase = getSupabase();
    let query = supabase
      .from("profiles")
      .select("id, full_name")
      .in(
        "id",
        cars.map((car) => car.ownerId).filter((id): id is string => Boolean(id)),
      );
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(error.code === "42501" ? ADMIN_DENIED : ADMIN_LOAD_ERROR);
    }
    const names = new Map((data ?? []).map((row) => [row.id, row.full_name]));
    return cars.map((car) => ({ ...car, ownerName: car.ownerId ? (names.get(car.ownerId) ?? null) : null }));
  } catch (error) {
    rethrow(error, ADMIN_LOAD_ERROR);
  }
}

export async function reviewAdminListing(carId: string, status: "approved" | "rejected", note: string): Promise<void> {
  try {
    const listingNote = status === "rejected" ? note.trim() : "";
    if (status === "rejected" && (listingNote.length < 4 || listingNote.length > 280)) {
      throw new Error(ADMIN_LISTING_NOTE);
    }
    const { error } = await getSupabase()
      .from("cars")
      .update({
        listing_status: status,
        listing_note: status === "rejected" ? listingNote : null,
      })
      .eq("id", carId);
    if (error) {
      throw new Error(ADMIN_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, ADMIN_SAVE_ERROR);
  }
}

export async function saveAdminCar(draft: CarDraft, carId?: string): Promise<void> {
  try {
    const payload = carWritePayload(draft);
    const supabase = getSupabase();
    const result = carId ? await supabase.from("cars").update(payload).eq("id", carId) : await supabase.from("cars").insert(payload);
    if (result.error) {
      throw new Error(ADMIN_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, ADMIN_SAVE_ERROR);
  }
}

export async function deleteAdminCar(carId: string): Promise<void> {
  try {
    const { error } = await getSupabase().from("cars").delete().eq("id", carId);
    if (error) {
      throw new Error(error.code === "23503" ? "Bu aracın rezervasyonu var. Önce kayıtları kapat." : ADMIN_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, ADMIN_SAVE_ERROR);
  }
}

export async function fetchAdminSupport(signal?: AbortSignal): Promise<AdminSupport[]> {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from("support_requests")
      .select("id, user_id, body, status, admin_reply, created_at")
      .order("created_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(ADMIN_LOAD_ERROR);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      body: row.body,
      status: row.status,
      adminReply: row.admin_reply,
      createdAt: row.created_at,
    }));
  } catch (error) {
    rethrow(error, ADMIN_LOAD_ERROR);
  }
}

export async function replyAdminSupport(id: string, status: SupportStatus, reply: string): Promise<void> {
  try {
    const text = reply.trim();
    const { error } = await getSupabase()
      .from("support_requests")
      .update({ status, admin_reply: text.length > 0 ? text : null })
      .eq("id", id);
    if (error) {
      throw new Error(ADMIN_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, ADMIN_SAVE_ERROR);
  }
}

export async function fetchAdminBookings(signal?: AbortSignal): Promise<AdminBooking[]> {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from("bookings")
      .select("id, user_id, car_id, starts_at, ends_at, total_amount, status, pnr, fulfillment, delivery_address")
      .order("starts_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(ADMIN_LOAD_ERROR);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      carId: row.car_id,
      startsAt: row.starts_at,
      endsAt: row.ends_at,
      totalAmount: Number(row.total_amount),
      status: row.status,
      pnr: row.pnr,
      fulfillment: row.fulfillment === "delivery" ? "delivery" : "pickup",
      deliveryAddress: row.delivery_address ?? null,
    }));
  } catch (error) {
    rethrow(error, ADMIN_LOAD_ERROR);
  }
}

export async function completeAdminBooking(id: string): Promise<void> {
  try {
    const { error } = await getSupabase().from("bookings").update({ status: "completed" }).eq("id", id);
    if (error) {
      throw new Error(ADMIN_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, ADMIN_SAVE_ERROR);
  }
}

export async function cancelAdminBooking(id: string): Promise<void> {
  try {
    const { error } = await getSupabase().from("bookings").update({ status: "cancelled" }).eq("id", id);
    if (error) {
      throw new Error(ADMIN_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, ADMIN_SAVE_ERROR);
  }
}

export type AdminAuditLog = {
  id: string;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  createdAt: string;
};

export async function fetchAdminAuditLogs(signal?: AbortSignal): Promise<AdminAuditLog[]> {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from("audit_logs")
      .select("id, actor_id, action, entity, entity_id, old_value, new_value, created_at")
      .order("created_at", { ascending: false })
      .limit(80);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(error.code === "42501" ? ADMIN_DENIED : ADMIN_LOAD_ERROR);
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      actorId: row.actor_id,
      action: row.action,
      entity: row.entity,
      entityId: row.entity_id,
      oldValue: row.old_value,
      newValue: row.new_value,
      createdAt: row.created_at,
    }));
  } catch (error) {
    rethrow(error, ADMIN_LOAD_ERROR);
  }
}
