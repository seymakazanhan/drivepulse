export const KPS_AUTH = "Oturumun kapandı. Giriş yapıp ehliyet doğrulamasını yeniden dene.";
export const KPS_DENIED = "Bu doğrulamayı yalnızca hesap sahibi veya yönetici başlatabilir.";
export const KPS_LOCKED = "Çok fazla hatalı deneme oldu. 15 dakika sonra yeniden dene.";
export const KPS_MISSING = "Doğrulama için T.C. kimlik numarası ve ehliyet belge numarası gerekli.";
export const KPS_FAILED = "Ehliyet doğrulaması şu an yapılamadı. Bağlantını kontrol edip yeniden dene.";
export const KPS_NOT_READY = "Kimlik doğrulama servisi şu an hazır değil. Biraz sonra yeniden dene.";
export const KPS_VERIFIED = "Ehliyetiniz doğrulandı";
export const KPS_REJECTED = "Bilgiler uyuşmuyor, lütfen kontrol edin";
export const KPS_PENDING = "Ehliyet doğrulaması bekleniyor.";
export const KPS_ERROR = "Ehliyet doğrulaması tamamlanamadı. Biraz sonra yeniden dene.";

const FRIENDLY = new Set([
  KPS_AUTH,
  KPS_DENIED,
  KPS_LOCKED,
  KPS_MISSING,
  KPS_FAILED,
  KPS_NOT_READY,
  KPS_VERIFIED,
  KPS_REJECTED,
  KPS_PENDING,
  KPS_ERROR,
]);

export function isFriendlyKpsError(message: string): boolean {
  return FRIENDLY.has(message);
}

export function kpsUserMessage(status: "PENDING" | "VERIFIED" | "REJECTED" | "ERROR", mode: "mock" | "live"): string {
  if (status === "VERIFIED") {
    return mode === "mock" ? "Ehliyetiniz doğrulandı. Bu sonuç test servisinden geldi; yönetici onayı ayrıca gerekir." : KPS_VERIFIED;
  }
  if (status === "REJECTED") {
    return KPS_REJECTED;
  }
  if (status === "ERROR") {
    return KPS_ERROR;
  }
  return KPS_PENDING;
}
