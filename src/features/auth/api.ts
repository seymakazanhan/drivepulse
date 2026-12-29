import type { User } from "@supabase/supabase-js";

import { getSupabase, getSupabaseConfig } from "../../services/supabase";

import { LEGAL_VERSION } from "../legal/documents";

import type { RegisterValues } from "./schemas";

export const EMAIL_CONFIRM_NOTICE = "Hesabın açıldı. Giriş yapıp doğrulama kodunu yaz.";
export const RESET_SENT_NOTICE = "Şifre yenileme kodu e-postana gönderildi. Gelen kutunu kontrol et.";

export function displayName(user: User | null): string | null {
  const value = user?.user_metadata?.full_name;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export type LoginChallenge = {
  challengeId: string;
  message: string;
};

function authMessage(payload: unknown, fallback: string): Error {
  const body = payload && typeof payload === "object" ? (payload as { msg?: unknown; error_code?: unknown; code?: unknown }) : {};
  const message = typeof body.msg === "string" && body.msg ? body.msg : fallback;
  const error = new Error(message);
  const code = typeof body.error_code === "string" ? body.error_code : typeof body.code === "string" ? body.code : "";
  if (code) {
    Object.assign(error, { code });
  }
  return error;
}

export async function startEmailSignIn(email: string, password: string): Promise<LoginChallenge> {
  const { url, anonKey } = getSupabaseConfig();
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw authMessage(payload, "E-posta veya şifre eşleşmedi. Bilgileri kontrol edip yeniden dene.");
  }
  const challengeId = payload && typeof payload === "object" && "challenge_id" in payload ? String(payload.challenge_id) : "";
  if (!challengeId) {
    throw new Error("Giriş doğrulaması başlatılamadı. Biraz sonra yeniden dene.");
  }
  return {
    challengeId,
    message:
      payload && typeof payload === "object" && typeof (payload as { message?: unknown }).message === "string"
        ? (payload as { message: string }).message
        : "Doğrulama kodu üretildi. Yerel geliştirmede kod bu bilgisayardaki .local/otp-inbox.json dosyasına yazılır.",
  };
}

export async function completeEmailSignIn(challengeId: string, code: string): Promise<void> {
  const { url, anonKey } = getSupabaseConfig();
  const response = await fetch(`${url}/auth/v1/mfa/verify`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ challenge_id: challengeId, code }),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw authMessage(payload, "Doğrulama kodu geçersiz veya süresi dolmuş. Yeni bir kod iste.");
  }
  const access = payload && typeof payload === "object" ? (payload as { access_token?: unknown; refresh_token?: unknown }) : {};
  if (typeof access.access_token !== "string" || typeof access.refresh_token !== "string") {
    throw new Error("Giriş tamamlanamadı. Kodu kontrol edip yeniden dene.");
  }
  const { error } = await getSupabase().auth.setSession({
    access_token: access.access_token,
    refresh_token: access.refresh_token,
  });
  if (error) {
    throw error;
  }
}

export async function signUpWithEmail(values: RegisterValues): Promise<{ needsEmailConfirm: boolean }> {
  const { data, error } = await getSupabase().auth.signUp({
    email: values.email,
    password: values.password,
    options: {
      data: {
        full_name: values.fullName,
        phone: values.phone,
        legal_version: LEGAL_VERSION,
        kvkk_accepted: values.legalAccepted,
        membership_accepted: values.legalAccepted,
        marketing_accepted: values.marketingAccepted,
      },
    },
  });
  if (error) {
    throw error;
  }
  return { needsEmailConfirm: !data.session };
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email);
  if (error) {
    throw error;
  }
}

export async function confirmPasswordReset(email: string, token: string, password: string): Promise<void> {
  const supabase = getSupabase();
  const verified = await supabase.auth.verifyOtp({ email, token, type: "recovery" });
  if (verified.error) {
    throw verified.error;
  }
  const updated = await supabase.auth.updateUser({ password });
  if (updated.error) {
    throw updated.error;
  }
  await supabase.auth.signOut();
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabase().auth.signOut();
  if (error) {
    throw error;
  }
}
