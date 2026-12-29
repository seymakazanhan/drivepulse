import { z } from "zod";

import { getSupabase, SupabaseConfigError } from "../../services/supabase";

export const SESSION_LOAD_ERROR = "Açık oturumlar şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const SESSION_REVOKE_ERROR = "Oturum şu an kapatılamadı. Biraz sonra yeniden dene.";
export const ACCOUNT_DELETE_ERROR = "Hesap şu an silinemedi. Doğrulama kodunu kontrol edip yeniden dene.";
export const ACCOUNT_DELETE_AUTH = "Oturumun kapandı. Giriş yapıp silme işlemini yeniden dene.";

export type OwnSession = {
  id: string;
  deviceLabel: string;
  createdAt: string;
  lastSeenAt: string;
};

const sessionRow = z.object({
  id: z.string().uuid(),
  device_label: z.string().nullable(),
  created_at: z.string(),
  last_seen_at: z.string(),
});

function rethrow(error: unknown, fallback: string): never {
  if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
    throw error;
  }
  if (error instanceof Error && error.message) {
    throw error;
  }
  throw new Error(fallback);
}

export async function listOwnSessions(signal?: AbortSignal): Promise<OwnSession[]> {
  try {
    const supabase = getSupabase();
    let query = supabase.rpc("list_own_sessions");
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(SESSION_LOAD_ERROR);
    }
    const rows = Array.isArray(data) ? data : [];
    return rows.flatMap((row) => {
      const parsed = sessionRow.safeParse(row);
      if (!parsed.success) {
        return [];
      }
      return [
        {
          id: parsed.data.id,
          deviceLabel: parsed.data.device_label?.trim() || "Bu cihaz",
          createdAt: parsed.data.created_at,
          lastSeenAt: parsed.data.last_seen_at,
        },
      ];
    });
  } catch (error) {
    rethrow(error, SESSION_LOAD_ERROR);
  }
}

export async function revokeOwnSession(sessionId: string): Promise<void> {
  try {
    const { data, error } = await getSupabase().rpc("revoke_own_session", { target_session: sessionId });
    if (error || data !== true) {
      throw new Error(SESSION_REVOKE_ERROR);
    }
  } catch (error) {
    rethrow(error, SESSION_REVOKE_ERROR);
  }
}

export async function deleteOwnAccount(ticketId: string): Promise<void> {
  try {
    const supabase = getSupabase();
    const session = await supabase.auth.getSession();
    if (!session.data.session) {
      throw new Error(ACCOUNT_DELETE_AUTH);
    }
    const { data, error } = await supabase.rpc("delete_own_account", { target_ticket: ticketId });
    if (error || data !== true) {
      throw new Error(ACCOUNT_DELETE_ERROR);
    }
    await supabase.auth.signOut();
  } catch (error) {
    rethrow(error, ACCOUNT_DELETE_ERROR);
  }
}
