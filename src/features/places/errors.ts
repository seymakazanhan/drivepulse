export const PLACES_AUTH = "Oturumun kapandı. Giriş yapıp yeniden dene.";
export const PLACES_FAILED = "Yakındaki noktalar şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const PLACES_NOT_READY = "Harita servisi şu an hazır değil. Biraz sonra yeniden dene.";
export const PLACES_QUERY = "Konum okunamadı. Açık bir alanda yeniden dene.";
export const PLACES_PERMISSION = "Konum izni kapalı. En yakın noktayı bulmak için ayarlardan konuma izin ver.";
export const PLACES_SERVICES = "Konum servisin kapalı. Cihaz ayarlarından konumu açıp yeniden dene.";
export const PLACES_IMPRECISE = "Konum yeterince net değil. Açık bir alana geçip yeniden dene.";
export const PLACES_EMPTY = "Bu çevrede açık bir çözüm noktası bulunamadı. Biraz ilerleyip yeniden dene.";
export const PLACES_NAV = "Yol tarifi açılamadı. Harita uygulamasını kontrol edip yeniden dene.";
export const PLACES_MISSING = "Bu ekran bir teşhis sonucundan açılır. AI Arıza Tercümanından en yakın noktayı yeniden iste.";
export const PLACES_CANCELLED = "Arama durduruldu. Hazır olunca yeniden dene.";

const FRIENDLY = new Set([
  PLACES_AUTH,
  PLACES_FAILED,
  PLACES_NOT_READY,
  PLACES_QUERY,
  PLACES_PERMISSION,
  PLACES_SERVICES,
  PLACES_IMPRECISE,
  PLACES_EMPTY,
  PLACES_NAV,
  PLACES_MISSING,
  PLACES_CANCELLED,
]);

export function isFriendlyPlacesError(message: string): boolean {
  return FRIENDLY.has(message);
}

export class PlacesFailure extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "PlacesFailure";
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
