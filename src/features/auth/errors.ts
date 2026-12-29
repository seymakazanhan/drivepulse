import { SupabaseConfigError } from "../../services/supabase";

const FALLBACK = "İşlem şu an tamamlanamadı. Biraz sonra yeniden dene.";

function errorCode(error: Error): string {
  if ("code" in error && typeof error.code === "string") {
    return error.code;
  }
  return "";
}

export function friendlyAuthError(error: unknown): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (!(error instanceof Error)) {
    return FALLBACK;
  }

  const code = errorCode(error);
  if (code === "invalid_credentials") {
    return "E-posta veya şifre eşleşmedi. Bilgileri kontrol edip yeniden dene.";
  }
  if (code === "user_already_exists" || code === "signup_failed") {
    return "Kayıt tamamlanamadı. Bilgileri kontrol edip yeniden dene.";
  }
  if (code === "weak_password") {
    return "Şifre en az 8 karakter olmalı ve büyük harf, küçük harf ile rakam içermeli.";
  }
  if (code === "session_not_found") {
    return "Oturumun süresi doldu. Yeniden giriş yap.";
  }
  if (code === "otp_expired" || code === "otp_disabled" || code === "otp_locked") {
    return error.message && /[çğıöşüı]/i.test(error.message)
      ? error.message
      : "Doğrulama kodu geçersiz veya süresi dolmuş. Yeni bir kod iste.";
  }
  if (code === "email_not_confirmed") {
    return "E-postanı doğrulaman gerekiyor. Gelen kutundaki bağlantıya dokun, sonra giriş yap.";
  }

  const lower = error.message.toLowerCase();
  if (lower.includes("failed to fetch") || lower.includes("network request failed")) {
    return "Bağlantı kurulamadı. İnternetini kontrol edip yeniden dene.";
  }
  if (/[çğıöşüı]/i.test(error.message) && error.message.length < 180) {
    return error.message;
  }
  return FALLBACK;
}
