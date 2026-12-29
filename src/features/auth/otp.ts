import { z } from "zod";

import { getSupabase, getSupabaseConfig, SupabaseConfigError } from "../../services/supabase";

export const OTP_SEND_ERROR = "Doğrulama kodu şu an gönderilemedi. Biraz sonra yeniden dene.";
export const OTP_VERIFY_ERROR = "Doğrulama kodu geçersiz veya süresi dolmuş. Yeni bir kod iste.";
export const OTP_AUTH = "Oturumun kapandı. Giriş yapıp yeniden dene.";

export type OtpPurpose = "checkout" | "delete_account";
export type OtpChannel = "email" | "sms";

export type OtpChallenge = {
  challengeId: string;
  purpose: OtpPurpose | "login";
  channel: OtpChannel;
  mock: boolean;
  message: string;
};

const challengeSchema = z.object({
  challenge_id: z.string().uuid(),
  purpose: z.enum(["login", "checkout", "delete_account"]),
  channel: z.enum(["email", "sms"]),
  mock: z.boolean().optional(),
  message: z.string().min(1),
});

const ticketSchema = z.object({
  ticket_id: z.string().uuid(),
  purpose: z.enum(["checkout", "delete_account"]),
});

async function messageFrom(response: Response, fallback: string): Promise<string> {
  const payload = (await response.clone().json().catch(() => null)) as { error?: unknown; msg?: unknown } | null;
  const text = typeof payload?.error === "string" ? payload.error : typeof payload?.msg === "string" ? payload.msg : "";
  if (text && /[çğıöşüı]/i.test(text) && text.length < 180) {
    return text;
  }
  return fallback;
}

export async function startAccountOtp(purpose: OtpPurpose, channel: OtpChannel, signal?: AbortSignal): Promise<OtpChallenge> {
  try {
    const { url, anonKey } = getSupabaseConfig();
    const session = await getSupabase().auth.getSession();
    const token = session.data.session?.access_token;
    if (!token) {
      throw new Error(OTP_AUTH);
    }
    const response = await fetch(`${url}/functions/v1/account-otp`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "start", purpose, channel }),
      signal,
    });
    if (!response.ok) {
      throw new Error(await messageFrom(response, OTP_SEND_ERROR));
    }
    const parsed = challengeSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error(OTP_SEND_ERROR);
    }
    return {
      challengeId: parsed.data.challenge_id,
      purpose: parsed.data.purpose,
      channel: parsed.data.channel,
      mock: parsed.data.mock !== false,
      message: parsed.data.message,
    };
  } catch (error) {
    if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    if (error instanceof Error && error.message) {
      throw error;
    }
    throw new Error(OTP_SEND_ERROR);
  }
}

export async function verifyAccountOtp(
  purpose: OtpPurpose,
  challengeId: string,
  code: string,
  signal?: AbortSignal,
): Promise<string> {
  try {
    const { url, anonKey } = getSupabaseConfig();
    const session = await getSupabase().auth.getSession();
    const token = session.data.session?.access_token;
    if (!token) {
      throw new Error(OTP_AUTH);
    }
    const response = await fetch(`${url}/functions/v1/account-otp`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "verify", purpose, challenge_id: challengeId, code }),
      signal,
    });
    if (!response.ok) {
      throw new Error(await messageFrom(response, OTP_VERIFY_ERROR));
    }
    const parsed = ticketSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error(OTP_VERIFY_ERROR);
    }
    return parsed.data.ticket_id;
  } catch (error) {
    if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    if (error instanceof Error && error.message) {
      throw error;
    }
    throw new Error(OTP_VERIFY_ERROR);
  }
}
