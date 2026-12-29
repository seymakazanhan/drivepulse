import { z } from "zod";

import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import { parseCarId } from "../cars/ids";

import { toWindows, type BusyWindow } from "./schedule";

export const AVAILABILITY_ERROR = "Müsaitlik şu an alınamadı. Bağlantını kontrol edip yeniden dene.";

const windowRows = z.array(
  z.object({
    starts_at: z.string().min(1),
    ends_at: z.string().min(1),
  }),
);

function rethrow(error: unknown): never {
  if (error instanceof SupabaseConfigError) {
    throw error;
  }
  if (error instanceof Error && error.name === "AbortError") {
    throw error;
  }
  if (error instanceof Error && error.message === AVAILABILITY_ERROR) {
    throw error;
  }
  throw new Error(AVAILABILITY_ERROR);
}

export async function fetchBusyWindows(carId: string, signal?: AbortSignal): Promise<BusyWindow[]> {
  if (!parseCarId(carId)) {
    throw new Error(AVAILABILITY_ERROR);
  }

  try {
    const supabase = getSupabase();
    let query = supabase.rpc("car_busy_windows", { target_car: carId });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      console.warn("busy windows failed", error.message);
      throw new Error(AVAILABILITY_ERROR);
    }
    const parsed = windowRows.safeParse(data ?? []);
    if (!parsed.success) {
      throw new Error(AVAILABILITY_ERROR);
    }
    const windows = toWindows(parsed.data.map((row) => ({ startsAt: row.starts_at, endsAt: row.ends_at })));
    if (!windows) {
      throw new Error(AVAILABILITY_ERROR);
    }
    return windows;
  } catch (error) {
    rethrow(error);
  }
}
