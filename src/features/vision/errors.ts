export const VISION_LOAD = "Araç bilgisi şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const VISION_IMAGE = "Bu fotoğraf okunamadı. İkaz ışığını yakından ve net çekip yeniden dene.";
export const VISION_FAILED = "Teşhis şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const VISION_AUTH = "Oturumun kapandı. Giriş yapıp yeniden dene.";
export const VISION_VEHICLE = "Bu kiralama için araç bilgisi bulunamadı. Aktif kiralamandan tercümanı yeniden aç.";
export const VISION_NOT_READY = "Teşhis servisi şu an hazır değil. Biraz sonra yeniden dene.";
export const VISION_SAVE_NOTE = "Sonuç hazır. Geçmişe yazılamadı; bağlantın düzelince yeni okutma kaydolur.";

const FRIENDLY = new Set([
  VISION_LOAD,
  VISION_IMAGE,
  VISION_FAILED,
  VISION_AUTH,
  VISION_VEHICLE,
  VISION_NOT_READY,
  VISION_SAVE_NOTE,
]);

export function isFriendlyVisionError(message: string): boolean {
  return FRIENDLY.has(message);
}

export class DiagnosisFailure extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "DiagnosisFailure";
    this.status = status;
  }
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof Error && error.name === "AbortError") {
    return true;
  }
  if (typeof error === "object" && error != null && "context" in error) {
    const context = (error as { context?: unknown }).context;
    if (context instanceof Error && context.name === "AbortError") {
      return true;
    }
  }
  return false;
}
