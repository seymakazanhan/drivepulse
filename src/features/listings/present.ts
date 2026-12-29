import type { ListingStatus } from "../../services/database.types";

export function listingLabel(status: ListingStatus): string {
  if (status === "approved") {
    return "Yayında";
  }
  if (status === "pending") {
    return "Onay bekliyor";
  }
  if (status === "paused") {
    return "Yayından alındı";
  }
  return "Reddedildi";
}

export function listingTone(status: ListingStatus): "safe" | "caution" | "stop" {
  if (status === "approved") {
    return "safe";
  }
  if (status === "rejected") {
    return "stop";
  }
  return "caution";
}

export function listingHint(status: ListingStatus, note: string | null): string {
  if (status === "approved") {
    return "Bu araç müşteri listesinde görünüyor.";
  }
  if (status === "pending") {
    return "Yönetici fotoğrafı ve bilgileri inceliyor. Onaylanınca kiralanabilir.";
  }
  if (status === "paused") {
    return "İlan kapalı. Yeniden açınca tekrar onaya gider.";
  }
  return note?.trim() ? note : "İlan reddedildi. Bilgileri düzeltip yeniden gönder.";
}
