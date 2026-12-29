import { ROAD_ASSIST_LABEL } from "./phone";

export const SUPPORT_LOAD_ERROR = "Teşhis raporu şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const SUPPORT_SEND_ERROR = "Rapor destek ekibine iletilemedi. Bağlantını kontrol edip yeniden dene.";
export const SUPPORT_AUTH = "Oturumun kapandı. Giriş yapıp raporu yeniden ilet.";
export const SUPPORT_EMPTY = "İletilecek kayıtlı bir teşhis yok. Önce AI Arıza Tercümanı ile bir uyarı okut.";
export const SUPPORT_MISSING = "Bu teşhis kaydı bulunamadı. Teşhis geçmişinden başka bir rapor seç.";
export const SUPPORT_CALL_ERROR = `Arama bu cihazda açılamadı. ${ROAD_ASSIST_LABEL} numarasını elle çevir.`;

const FRIENDLY = new Set([
  SUPPORT_LOAD_ERROR,
  SUPPORT_SEND_ERROR,
  SUPPORT_AUTH,
  SUPPORT_EMPTY,
  SUPPORT_MISSING,
  SUPPORT_CALL_ERROR,
]);

export function isFriendlySupportError(message: string): boolean {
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

export function supportFailure(error: unknown, fallback: string): string {
  const { code, blob } = errorParts(error);
  if (code === "PGRST301" || code === "42501" || /jwt|row-level security/i.test(blob)) {
    return SUPPORT_AUTH;
  }
  return fallback;
}
