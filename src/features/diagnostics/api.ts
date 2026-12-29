import { z } from "zod";

import { getSupabase, SupabaseConfigError } from "../../services/supabase";

import { DIAGNOSTICS_LOAD_ERROR, diagnosticFailure, isFriendlyDiagnosticError } from "./errors";
import { assembleDiagnostics, type DiagnosticItem } from "./history";

const DIAGNOSTIC_COLUMNS =
  "id, car_id, media_kind, light_name, urgency, explanation, immediate_action, needed_service_type, created_at";

function rethrow(error: unknown): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && isFriendlyDiagnosticError(error.message)) {
    throw error;
  }
  throw new Error(DIAGNOSTICS_LOAD_ERROR);
}

export async function fetchDiagnostics(signal?: AbortSignal): Promise<DiagnosticItem[]> {
  try {
    const supabase = getSupabase();
    let query = supabase.from("ai_diagnostics").select(DIAGNOSTIC_COLUMNS).order("created_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      console.warn("diagnostics select failed", error.code);
      throw new Error(diagnosticFailure(error));
    }
    const rows = data ?? [];
    const carIds = [...new Set(rows.flatMap((row) => (row.car_id ? [row.car_id] : [])))];
    let cars: { id: string; brand: string; model: string; recommended_tire_pressure_psi?: number }[] = [];
    if (carIds.length > 0) {
      let carsQuery = supabase.from("cars").select("id, brand, model, recommended_tire_pressure_psi").in("id", carIds);
      if (signal) {
        carsQuery = carsQuery.abortSignal(signal);
      }
      const carsResult = await carsQuery;
      if (carsResult.error) {
        console.warn("diagnostic cars select failed", carsResult.error.code);
        throw new Error(diagnosticFailure(carsResult.error));
      }
      cars = carsResult.data ?? [];
    }
    const items = assembleDiagnostics(rows, cars);
    if (!items || items.length !== rows.length) {
      throw new Error(DIAGNOSTICS_LOAD_ERROR);
    }
    return items;
  } catch (error) {
    rethrow(error);
  }
}

export async function fetchDiagnosticById(id: string, signal?: AbortSignal): Promise<DiagnosticItem | null> {
  if (!z.string().uuid().safeParse(id).success) {
    return null;
  }
  try {
    const supabase = getSupabase();
    let query = supabase.from("ai_diagnostics").select(DIAGNOSTIC_COLUMNS).eq("id", id);
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.maybeSingle();
    if (error) {
      console.warn("diagnostic select failed", error.code);
      throw new Error(diagnosticFailure(error));
    }
    if (!data) {
      return null;
    }
    const carIds = data.car_id ? [data.car_id] : [];
    let cars: { id: string; brand: string; model: string; recommended_tire_pressure_psi?: number }[] = [];
    if (carIds.length > 0) {
      let carsQuery = supabase.from("cars").select("id, brand, model, recommended_tire_pressure_psi").in("id", carIds);
      if (signal) {
        carsQuery = carsQuery.abortSignal(signal);
      }
      const carsResult = await carsQuery;
      if (carsResult.error) {
        console.warn("diagnostic cars select failed", carsResult.error.code);
        throw new Error(diagnosticFailure(carsResult.error));
      }
      cars = carsResult.data ?? [];
    }
    const items = assembleDiagnostics([data], cars);
    if (!items || items.length !== 1) {
      throw new Error(DIAGNOSTICS_LOAD_ERROR);
    }
    return items[0] ?? null;
  } catch (error) {
    rethrow(error);
  }
}
