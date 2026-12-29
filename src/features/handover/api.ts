import { z } from "zod";

import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import { parseCarId } from "../cars/ids";

export const HANDOVER_SAVE_ERROR = "Teslim tutanağı şu an kaydedilemedi. Bağlantını kontrol edip yeniden dene.";
export const HANDOVER_PHOTO_ERROR = "Fotoğraf JPEG olarak hazırlanamadı. Yeniden çek.";

const photoSchema = z.object({
  image_base64: z.string().regex(/^\/9j\/[A-Za-z0-9+/=]+$/).max(1_400_000),
  captured_at: z.string().datetime(),
});

const saveSchema = z.object({
  bookingId: z.string().uuid(),
  phase: z.enum(["pickup", "return"]),
  note: z.string().trim().max(280),
  photos: z.array(photoSchema).min(1).max(3),
});

export type HandoverReport = {
  id: string;
  phase: "pickup" | "return";
  note: string | null;
  createdAt: string;
  photos: { id: string; capturedAt: string; createdAt: string; imageBase64: string }[];
};

function rethrow(error: unknown): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && error.message === HANDOVER_SAVE_ERROR) {
    throw error;
  }
  throw new Error(HANDOVER_SAVE_ERROR);
}

export function jpegPayload(dataUri: string): string | null {
  const match = /^data:image\/jpeg;base64,(\/9j\/[A-Za-z0-9+/=]+)$/.exec(dataUri);
  return match?.[1] ?? null;
}

export async function fetchHandoverReports(bookingId: string, signal?: AbortSignal): Promise<HandoverReport[]> {
  if (!parseCarId(bookingId)) {
    return [];
  }
  try {
    const supabase = getSupabase();
    let query = supabase
      .from("handover_reports")
      .select("id, phase, note, created_at")
      .eq("booking_id", bookingId)
      .order("created_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(HANDOVER_SAVE_ERROR);
    }
    const reports = data ?? [];
    let photos: { id: string; report_id: string; captured_at: string; created_at: string; image_base64: string }[] = [];
    if (reports.length > 0) {
      let photoQuery = supabase.rpc("read_handover_photos", { target_booking: bookingId });
      if (signal) {
        photoQuery = photoQuery.abortSignal(signal);
      }
      const photoResult = await photoQuery;
      if (photoResult.error) {
        throw new Error(HANDOVER_SAVE_ERROR);
      }
      photos = Array.isArray(photoResult.data) ? photoResult.data : [];
    }
    return reports.map((row) => ({
      id: row.id,
      phase: row.phase,
      note: row.note,
      createdAt: row.created_at,
      photos: photos
        .filter((photo) => photo.report_id === row.id)
        .map((photo) => ({
          id: photo.id,
          capturedAt: photo.captured_at,
          createdAt: photo.created_at,
          imageBase64: photo.image_base64,
        })),
    }));
  } catch (error) {
    rethrow(error);
  }
}

export async function saveHandover(input: z.input<typeof saveSchema>): Promise<string> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(HANDOVER_PHOTO_ERROR);
  }
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc("save_handover", {
      target_booking: parsed.data.bookingId,
      target_phase: parsed.data.phase,
      target_note: parsed.data.note || null,
      photos: parsed.data.photos,
    });
    if (error || typeof data !== "string") {
      throw new Error(HANDOVER_SAVE_ERROR);
    }
    return data;
  } catch (error) {
    rethrow(error);
  }
}
