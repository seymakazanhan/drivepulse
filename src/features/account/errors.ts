export const PROFILE_LOAD_ERROR = "Profilin şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const PROFILE_SAVE_ERROR = "Profilin şu an kaydedilemedi. Bağlantını kontrol edip yeniden dene.";
export const PROFILE_AUTH = "Oturumun kapandı. Giriş yapıp bilgilerini yeniden kaydet.";
export const LICENSE_PHOTO_REQUIRED = "Ehliyetinin ön yüz fotoğrafını ekle. Belge olmadan inceleme başlayamaz.";
export const LICENSE_PHOTO_INVALID = "Bu fotoğraf okunamadı. Ehliyetin ön yüzünü net çekip yeniden dene.";
export const LICENSE_PHOTO_DENIED = "Fotoğraf izni kapalı. İzni açıp ehliyet fotoğrafını yeniden seç.";
export { KPS_FAILED, KPS_LOCKED, KPS_MISSING, KPS_REJECTED, KPS_VERIFIED } from "../kps/errors";

const FRIENDLY = new Set([
  PROFILE_LOAD_ERROR,
  PROFILE_SAVE_ERROR,
  PROFILE_AUTH,
  LICENSE_PHOTO_REQUIRED,
  LICENSE_PHOTO_INVALID,
  LICENSE_PHOTO_DENIED,
  "Ehliyet doğrulaması şu an yapılamadı. Bağlantını kontrol edip yeniden dene.",
  "Çok fazla hatalı deneme oldu. 15 dakika sonra yeniden dene.",
  "Doğrulama için T.C. kimlik numarası ve ehliyet belge numarası gerekli.",
  "Bilgiler uyuşmuyor, lütfen kontrol edin",
  "Ehliyetiniz doğrulandı",
]);

export function isFriendlyProfileError(message: string): boolean {
  return FRIENDLY.has(message);
}

function errorParts(error: unknown): { code: string; blob: string } {
  if (typeof error !== "object" || error == null) {
    return { code: "", blob: "" };
  }
  const code = "code" in error && error.code != null ? String(error.code) : "";
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  const details = "details" in error && typeof error.details === "string" ? error.details : "";
  return { code, blob: `${message} ${details}` };
}

export function profileFailure(error: unknown, fallback: string): string {
  const { code, blob } = errorParts(error);
  if (code === "PGRST301" || /jwt/i.test(blob)) {
    return PROFILE_AUTH;
  }
  if (code === "42501" && /row-level security/i.test(blob)) {
    return PROFILE_AUTH;
  }
  return fallback;
}
