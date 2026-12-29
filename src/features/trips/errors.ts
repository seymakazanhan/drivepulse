export const TRIPS_LOAD_ERROR = "Rezervasyonların şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const TRIPS_AUTH = "Oturumun kapandı. Giriş yapıp listeyi yeniden aç.";
export const CANCEL_REJECTED = "Bu rezervasyon iptal edilemedi. Yalnızca henüz başlamamış bir kiralamayı iptal edebilirsin.";
export const CANCEL_FAILED = "İptal şu an tamamlanamadı. Bağlantını kontrol edip yeniden dene.";

const FRIENDLY = new Set([TRIPS_LOAD_ERROR, TRIPS_AUTH, CANCEL_REJECTED, CANCEL_FAILED]);

export function isFriendlyTripError(message: string): boolean {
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

export function tripFailure(error: unknown): string {
  const { code, blob } = errorParts(error);
  if (/booking_already_started|booking_status_locked|booking_fields_locked/i.test(blob)) {
    return CANCEL_REJECTED;
  }
  if (code === "PGRST301" || /jwt/i.test(blob) || (code === "42501" && /row-level security/i.test(blob))) {
    return TRIPS_AUTH;
  }
  return TRIPS_LOAD_ERROR;
}

export function cancelFailure(error: unknown): string {
  const { code, blob } = errorParts(error);
  if (/booking_already_started|booking_status_locked|booking_fields_locked/i.test(blob) || code === "PGRST116") {
    return CANCEL_REJECTED;
  }
  if (code === "PGRST301" || /jwt/i.test(blob) || (code === "42501" && /row-level security/i.test(blob))) {
    return TRIPS_AUTH;
  }
  return CANCEL_FAILED;
}
