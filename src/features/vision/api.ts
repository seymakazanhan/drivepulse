import { getSupabase, SupabaseConfigError } from "../../services/supabase";

import { isAbortError, isFriendlyVisionError, VISION_AUTH, VISION_FAILED, VISION_IMAGE, VISION_LOAD, VISION_SAVE_NOTE } from "./errors";
import { mediaUrlFor, type JpegPayload } from "./image";
import { diagnosticInsert, parseVisionReport, type VisionReport } from "./report";
import { parseVehicleRow, type VehicleFacts } from "./vehicle";

const CAR_COLUMNS = "id, brand, model, year, fuel_type, transmission, recommended_tire_pressure_psi, engine_type, power_hp";

function rethrow(error: unknown, fallback: string): never {
  if (error instanceof SupabaseConfigError || isAbortError(error)) {
    throw error;
  }
  if (error instanceof Error && isFriendlyVisionError(error.message)) {
    throw error;
  }
  throw new Error(fallback);
}

export async function fetchVehicleFacts(carId: string, bookingId: string, signal?: AbortSignal): Promise<VehicleFacts> {
  try {
    const supabase = getSupabase();
    let query = supabase.from("cars").select(CAR_COLUMNS).eq("id", carId);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      console.warn("vision car select failed", error.code);
      throw new Error(error.code === "PGRST301" ? VISION_AUTH : VISION_LOAD);
    }
    const vehicle = parseVehicleRow(data, bookingId);
    if (!vehicle) {
      throw new Error(VISION_LOAD);
    }
    return vehicle;
  } catch (error) {
    rethrow(error, VISION_LOAD);
  }
}

async function messageFromInvoke(error: unknown): Promise<string> {
  if (isAbortError(error)) {
    const aborted = new Error("The operation was aborted.");
    aborted.name = "AbortError";
    throw aborted;
  }
  const context = typeof error === "object" && error != null && "context" in error ? (error as { context?: unknown }).context : null;
  if (context instanceof Response) {
    const payload = (await context.clone().json().catch(() => null)) as { error?: unknown } | null;
    if (payload && typeof payload.error === "string" && isFriendlyVisionError(payload.error)) {
      return payload.error;
    }
  }
  return VISION_FAILED;
}

export async function diagnoseCapture(input: {
  jpeg: JpegPayload;
  vehicle: VehicleFacts;
  signal?: AbortSignal;
}): Promise<{ report: VisionReport; saved: boolean; saveNote: string | null; diagnosticId: string | null }> {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.functions.invoke("diagnose-light", {
      body: {
        imageBase64: input.jpeg.base64,
        mimeType: "image/jpeg",
        carId: input.vehicle.carId,
        bookingId: input.vehicle.bookingId,
        width: input.jpeg.width,
        height: input.jpeg.height,
      },
      signal: input.signal,
      timeout: 25_000,
    });
    if (error) {
      throw new Error(await messageFromInvoke(error));
    }
    const report = parseVisionReport(data);
    if (!report) {
      throw new Error(VISION_FAILED);
    }
    const diagnosticId = await saveVisionReport(input.vehicle, report, input.jpeg, input.signal);
    return { report, saved: diagnosticId != null, saveNote: diagnosticId ? null : VISION_SAVE_NOTE, diagnosticId };
  } catch (error) {
    rethrow(error, VISION_FAILED);
  }
}

export async function saveVisionReport(vehicle: VehicleFacts, report: VisionReport, jpeg: JpegPayload, signal?: AbortSignal): Promise<string | null> {
  try {
    const supabase = getSupabase();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session?.user.id) {
      return null;
    }
    const row = diagnosticInsert({
      userId: sessionData.session.user.id,
      vehicle,
      report,
      mediaUrl: mediaUrlFor(jpeg.base64, jpeg.byteLength),
    });
    if (!row) {
      return null;
    }
    let query = supabase.rpc("save_own_diagnostic", {
      p_car_id: row.car_id,
      p_booking_id: row.booking_id,
      p_media_kind: row.media_kind,
      p_media_url: row.media_url,
      p_light_name: row.light_name,
      p_urgency: row.urgency,
      p_explanation: row.explanation,
      p_immediate_action: row.immediate_action,
      p_needed_service_type: row.needed_service_type,
    });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error || typeof data !== "string") {
      console.warn("vision insert failed", error?.code);
      return null;
    }
    return data;
  } catch (error) {
    if (isAbortError(error)) {
      throw error;
    }
    return null;
  }
}

export { VISION_IMAGE };
