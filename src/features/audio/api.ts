import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import { isAbortError } from "../vision/errors";

import type { AudioPayload } from "./clip";
import { AUDIO_FAILED, AUDIO_SAVE_NOTE, isFriendlyAudioError } from "./errors";
import { diagnosticInsert, parseAcousticReport, type AcousticReport } from "./report";
import type { VehicleFacts } from "../vision/vehicle";

function rethrow(error: unknown, fallback: string): never {
  if (error instanceof SupabaseConfigError || isAbortError(error)) {
    throw error;
  }
  if (error instanceof Error && isFriendlyAudioError(error.message)) {
    throw error;
  }
  throw new Error(fallback);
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
    if (payload && typeof payload.error === "string" && isFriendlyAudioError(payload.error)) {
      return payload.error;
    }
  }
  return AUDIO_FAILED;
}

export async function diagnoseSound(input: {
  clip: AudioPayload;
  vehicle: VehicleFacts;
  signal?: AbortSignal;
}): Promise<{ report: AcousticReport; saved: boolean; saveNote: string | null; diagnosticId: string | null }> {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.functions.invoke("diagnose-sound", {
      body: {
        audioBase64: input.clip.base64,
        mimeType: input.clip.mimeType,
        durationMs: input.clip.durationMs,
        carId: input.vehicle.carId,
        bookingId: input.vehicle.bookingId,
      },
      signal: input.signal,
      timeout: 25_000,
    });
    if (error) {
      throw new Error(await messageFromInvoke(error));
    }
    const report = parseAcousticReport(data);
    if (!report) {
      throw new Error(AUDIO_FAILED);
    }
    const diagnosticId = await saveAudioReport(input.vehicle, report, input.clip, input.signal);
    return { report, saved: diagnosticId != null, saveNote: diagnosticId ? null : AUDIO_SAVE_NOTE, diagnosticId };
  } catch (error) {
    rethrow(error, AUDIO_FAILED);
  }
}

export async function saveAudioReport(vehicle: VehicleFacts, report: AcousticReport, clip: AudioPayload, signal?: AbortSignal): Promise<string | null> {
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
      clip,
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
      console.warn("audio insert failed", error?.code);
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
