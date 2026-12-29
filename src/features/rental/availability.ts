import { getSupabase, SupabaseConfigError } from "../../services/supabase";

export const AVAILABILITY_FILTER_ERROR = "Uygunluk şu an kontrol edilemedi. Liste tarih filtresi olmadan duruyor.";

export async function fetchBusyCarIds(startsAt: string, endsAt: string, signal?: AbortSignal): Promise<string[]> {
  try {
    const supabase = getSupabase();
    let query = supabase.rpc("busy_car_ids", { p_starts: startsAt, p_ends: endsAt });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(AVAILABILITY_FILTER_ERROR);
    }
    return (data ?? []).map((row) => row.car_id).filter((id): id is string => typeof id === "string");
  } catch (error) {
    if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    if (error instanceof Error && error.message === AVAILABILITY_FILTER_ERROR) {
      throw error;
    }
    throw new Error(AVAILABILITY_FILTER_ERROR);
  }
}
