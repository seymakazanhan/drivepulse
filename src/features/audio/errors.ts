export const AUDIO_CLIP = "Bu ses kaydı okunamadı. Motoru 10 ile 15 saniye kaydedip yeniden dene.";
export const AUDIO_SHORT = "Kayıt 10 saniyeden kısa. Motor sesini biraz daha uzun tut.";
export const AUDIO_LONG = "Kayıt 15 saniyeyi geçti. Daha kısa bir kesit alıp yeniden dene.";
export const AUDIO_LARGE = "Ses kaydı çok büyük. 15 saniyelik yeni bir kayıt al.";
export const AUDIO_PERMISSION = "Mikrofon izni kapalı. Ayarlardan mikrofona izin verip yeniden dene.";
export const AUDIO_FAILED = "Teşhis şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const AUDIO_AUTH = "Oturumun kapandı. Giriş yapıp yeniden dene.";
export const AUDIO_VEHICLE = "Bu kiralama için araç bilgisi bulunamadı. Aktif kiralamandan tercümanı yeniden aç.";
export const AUDIO_NOT_READY = "Teşhis servisi şu an hazır değil. Biraz sonra yeniden dene.";
export const AUDIO_SAVE_NOTE = "Sonuç hazır. Geçmişe yazılamadı; bağlantın düzelince yeni kayıt kaydolur.";

const FRIENDLY = new Set([
  AUDIO_CLIP,
  AUDIO_SHORT,
  AUDIO_LONG,
  AUDIO_LARGE,
  AUDIO_PERMISSION,
  AUDIO_FAILED,
  AUDIO_AUTH,
  AUDIO_VEHICLE,
  AUDIO_NOT_READY,
  AUDIO_SAVE_NOTE,
]);

export function isFriendlyAudioError(message: string): boolean {
  return FRIENDLY.has(message);
}
