export const FAQ_LOAD_ERROR = "Sık sorulanlar şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const FAQ_SEND_ERROR = "Soru şu an iletilemedi. Bağlantını kontrol edip yeniden dene.";
export const FAQ_AUTH = "Soruyu göndermek için giriş yap. Sık sorulanlar giriş istemez.";
export const FAQ_SAVE_ERROR = "SSS kaydı şu an yazılamadı. Bilgileri kontrol edip yeniden dene.";

const FRIENDLY = new Set([FAQ_LOAD_ERROR, FAQ_SEND_ERROR, FAQ_AUTH, FAQ_SAVE_ERROR]);

export function isFriendlyFaqError(message: string): boolean {
  return FRIENDLY.has(message) || message.startsWith("Soru") || message.startsWith("Yanıt");
}

export function faqFailure(error: unknown, fallback: string): string {
  if (typeof error !== "object" || error == null) {
    return fallback;
  }
  const code = "code" in error && error.code != null ? String(error.code) : "";
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  if (code === "PGRST301" || code === "42501" || /jwt|row-level security/i.test(message)) {
    return FAQ_AUTH;
  }
  return fallback;
}
