import { z } from "zod";

import { getSupabase, SupabaseConfigError } from "../../services/supabase";

export const ASSIST_SAVE_ERROR = "Destek kaydı şu an iletilemedi. Hattı aramaya devam edebilirsin.";

const saveSchema = z.object({
  bookingId: z.string().uuid().nullable(),
  kind: z.enum(["accident", "breakdown"]),
  note: z.string().trim().max(280),
  latitude: z.number().gte(-90).lte(90).nullable(),
  longitude: z.number().gte(-180).lte(180).nullable(),
});

function rethrow(error: unknown): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && error.message === ASSIST_SAVE_ERROR) {
    throw error;
  }
  throw new Error(ASSIST_SAVE_ERROR);
}

export async function saveAssistRequest(input: z.input<typeof saveSchema>): Promise<string> {
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success || (parsed.data.latitude == null) !== (parsed.data.longitude == null)) {
    throw new Error(ASSIST_SAVE_ERROR);
  }
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc("save_assist_request", {
      target_booking: parsed.data.bookingId,
      target_kind: parsed.data.kind,
      target_note: parsed.data.note || null,
      target_lat: parsed.data.latitude,
      target_lng: parsed.data.longitude,
    });
    if (error || typeof data !== "string") {
      throw new Error(ASSIST_SAVE_ERROR);
    }
    return data;
  } catch (error) {
    rethrow(error);
  }
}
