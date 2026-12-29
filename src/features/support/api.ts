import type { SupportRequestRow } from "../../services/database.types";
import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import type { DiagnosticItem } from "../diagnostics/history";

import { supportRow } from "./brief";
import { isFriendlySupportError, SUPPORT_AUTH, SUPPORT_SEND_ERROR, supportFailure } from "./errors";

export type SupportHandoff = Pick<SupportRequestRow, "id">;

export type OwnSupport = {
  id: string;
  body: string;
  status: SupportRequestRow["status"];
  adminReply: string | null;
  createdAt: string;
};

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function rethrow(error: unknown): never {
  if (error instanceof SupabaseConfigError || isAbort(error)) {
    throw error;
  }
  if (error instanceof Error && isFriendlySupportError(error.message)) {
    throw error;
  }
  throw new Error(SUPPORT_SEND_ERROR);
}

export async function sendDiagnosticReport(item: DiagnosticItem, signal?: AbortSignal): Promise<SupportHandoff> {
  try {
    const supabase = getSupabase();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (sessionError || !userId) {
      throw new Error(SUPPORT_AUTH);
    }
    const row = supportRow(userId, item);
    if (!row) {
      throw new Error(SUPPORT_SEND_ERROR);
    }
    let query = supabase.from("support_requests").insert(row).select("id");
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.single();
    if (error || !data?.id) {
      console.warn("support insert failed", error?.code);
      throw new Error(supportFailure(error, SUPPORT_SEND_ERROR));
    }
    return { id: data.id };
  } catch (error) {
    rethrow(error);
  }
}

export async function sendSupportNote(body: string, signal?: AbortSignal): Promise<SupportHandoff> {
  try {
    const text = body.trim();
    if (text.length < 24 || text.length > 2000) {
      throw new Error(SUPPORT_SEND_ERROR);
    }
    const supabase = getSupabase();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (sessionError || !userId) {
      throw new Error(SUPPORT_AUTH);
    }
    let query = supabase.from("support_requests").insert({ user_id: userId, diagnostic_id: null, body: text }).select("id");
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query.single();
    if (error || !data?.id) {
      throw new Error(supportFailure(error, SUPPORT_SEND_ERROR));
    }
    return { id: data.id };
  } catch (error) {
    rethrow(error);
  }
}

export async function fetchOwnSupport(signal?: AbortSignal): Promise<OwnSupport[]> {
  try {
    const supabase = getSupabase();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (sessionError || !userId) {
      return [];
    }
    let query = supabase
      .from("support_requests")
      .select("id, body, status, admin_reply, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(supportFailure(error, SUPPORT_SEND_ERROR));
    }
    return (data ?? []).map((row) => ({
      id: row.id,
      body: row.body,
      status: row.status,
      adminReply: row.admin_reply,
      createdAt: row.created_at,
    }));
  } catch (error) {
    rethrow(error);
  }
}
