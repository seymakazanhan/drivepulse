export const DRIVER_ERROR = "Sürücü bilgisi şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const BOOKING_SAVE_ERROR = "Rezervasyon şu an kaydedilemedi. Bağlantını kontrol edip yeniden dene.";
export const BOOKING_OVERLAP = "Bu aralık az önce doldu. Tarih ekranına dönüp başka bir saat seç.";
export const BOOKING_AUTH = "Oturumun kapandı. Giriş yapıp ödemeyi yeniden dene.";
export const BOOKING_CAR_MISSING = "Bu araç şu an kiralanamıyor. Ana sayfadan başka bir araç seç.";
export const SCHEDULE_MISMATCH = "Alış veya teslim saati bu takvime uymuyor. Tarih ekranına dön.";
export const CARD_FIELDS_ERROR = "Kart bilgilerinde düzeltilmesi gereken alanlar var.";
export const BOOKING_LICENSE = "Kiralama için ehliyetinin yönetici onayından geçmiş olması gerekir. Profilinden belgeyi gönder.";
export const BOOKING_ADDRESS = "Teslim adresini mahalle ve sokakla birlikte yaz.";
export const BOOKING_OWN_CAR = "Kendi ilanını kiralayamazsın. Başka bir araç seç.";
export const BOOKING_RENTAL_CONSENT = "Kiralama koşulları ve ön bilgilendirme onaylanmadan rezervasyon tamamlanmaz.";
export const BOOKING_OTP = "Ödeme için doğrulama kodu gerekli. Kodu isteyip yeniden dene.";
export const BOOKING_COUPON = "Bu kupon kodu geçerli değil ya da süresi dolmuş.";
export const BOOKING_PENDING = "Ödemesi tamamlanmamış bir rezervasyonun var. Önce onu öde veya süresinin dolmasını bekle.";

const FRIENDLY = new Set([
  DRIVER_ERROR,
  BOOKING_SAVE_ERROR,
  BOOKING_OVERLAP,
  BOOKING_AUTH,
  BOOKING_CAR_MISSING,
  SCHEDULE_MISMATCH,
  CARD_FIELDS_ERROR,
  BOOKING_LICENSE,
  BOOKING_ADDRESS,
  BOOKING_OWN_CAR,
  BOOKING_RENTAL_CONSENT,
  BOOKING_OTP,
  BOOKING_COUPON,
  BOOKING_PENDING,
]);

export function isFriendlyCheckoutError(message: string): boolean {
  return FRIENDLY.has(message);
}

function errorText(error: unknown): { code: string; blob: string } {
  if (typeof error !== "object" || error == null) {
    return { code: "", blob: "" };
  }
  const code = "code" in error && error.code != null ? String(error.code) : "";
  const message = "message" in error && typeof error.message === "string" ? error.message : "";
  const details = "details" in error && typeof error.details === "string" ? error.details : "";
  return { code, blob: `${message} ${details}` };
}

export function isPnrCollision(error: unknown): boolean {
  const { code, blob } = errorText(error);
  return code === "23505" && /pnr/i.test(blob);
}

export function bookingFailure(error: unknown): string {
  const { code, blob } = errorText(error);
  if (code === "23P01" || /bookings_no_active_overlap|exclusion constraint/i.test(blob)) {
    return BOOKING_OVERLAP;
  }
  if (code === "23503" && /car_id|public\.cars|\bcars\b/i.test(blob)) {
    return BOOKING_CAR_MISSING;
  }
  if (code === "23503" && /user_id|auth\.users|\busers\b/i.test(blob)) {
    return BOOKING_AUTH;
  }
  if (/booking_license_required/i.test(blob)) {
    return BOOKING_LICENSE;
  }
  if (/booking_delivery_address/i.test(blob)) {
    return BOOKING_ADDRESS;
  }
  if (/booking_own_car/i.test(blob)) {
    return BOOKING_OWN_CAR;
  }
  if (/booking_rental_consent_required/i.test(blob)) {
    return BOOKING_RENTAL_CONSENT;
  }
  if (/booking_otp_required/i.test(blob)) {
    return BOOKING_OTP;
  }
  if (/booking_payment_pending/i.test(blob)) {
    return BOOKING_PENDING;
  }
  if (/coupon_invalid/i.test(blob)) {
    return BOOKING_COUPON;
  }
  if (/booking_car_missing/i.test(blob)) {
    return BOOKING_CAR_MISSING;
  }
  if (code === "42501" || code === "PGRST301" || /row-level security|jwt/i.test(blob)) {
    return BOOKING_AUTH;
  }
  return BOOKING_SAVE_ERROR;
}
