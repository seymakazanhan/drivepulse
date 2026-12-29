import { z } from "zod";

import { getSupabase, getSupabaseConfig, SupabaseConfigError } from "../../services/supabase";

import { BOOKING_AUTH } from "./errors";

export const IYZICO_INIT_ERROR = "Ödeme formu şu an açılamadı. Bağlantını kontrol edip yeniden dene.";
export const IYZICO_KEY_ERROR = "iyzico anahtarları henüz yok. .env dosyasına sandbox anahtarlarını ekle.";

const initSchema = z.object({
  checkoutFormContent: z.string().min(20).max(200_000),
  token: z.string().min(8).max(200),
});

export function isSafeCheckoutForm(content: string): boolean {
  const text = content.trim();
  if (text.length < 20 || text.length > 200_000) {
    return false;
  }
  if (/javascript:|vbscript:|data:text\/html|<iframe|<object|<embed|<link|srcdoc\s*=/i.test(text)) {
    return false;
  }
  if (/\son[a-z]+\s*=/i.test(text)) {
    return false;
  }
  const scripts = text.matchAll(/<script\b([^>]*)>/gi);
  for (const match of scripts) {
    const src = match[1]?.match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
    if (src && !/^https:\/\/([a-z0-9-]+\.)*(iyzipay\.com|iyzico\.com)\//i.test(src)) {
      return false;
    }
  }
  return /iyzipay|iyziInit|checkoutform/i.test(text);
}

export async function initializeIyzicoCheckout(bookingId: string, signal?: AbortSignal): Promise<string> {
  const parsedId = z.string().uuid().safeParse(bookingId);
  if (!parsedId.success) {
    throw new Error(IYZICO_INIT_ERROR);
  }

  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.auth.getSession();
    const access = data.session?.access_token;
    if (error || !access) {
      throw new Error(BOOKING_AUTH);
    }
    const { url, anonKey } = getSupabaseConfig();
    const response = await fetch(`${url}/api/payments/iyzico/initialize`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${access}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ rezervasyon_id: parsedId.data }),
      signal,
    });
    const payload = (await response.json().catch(() => null)) as { error?: unknown; checkoutFormContent?: unknown; token?: unknown } | null;
    if (!response.ok) {
      const message = typeof payload?.error === "string" ? payload.error : IYZICO_INIT_ERROR;
      throw new Error(/[çğıöşüı]/i.test(message) ? message : IYZICO_INIT_ERROR);
    }
    const parsed = initSchema.safeParse(payload);
    if (!parsed.success || !isSafeCheckoutForm(parsed.data.checkoutFormContent)) {
      throw new Error(IYZICO_INIT_ERROR);
    }
    return parsed.data.checkoutFormContent;
  } catch (error) {
    if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    if (error instanceof Error && /[çğıöşüı]/i.test(error.message)) {
      throw error;
    }
    throw new Error(IYZICO_INIT_ERROR);
  }
}
