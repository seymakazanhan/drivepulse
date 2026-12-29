import type { KpsStatus } from "./service";

export function kpsLabel(status: KpsStatus | null | undefined): string {
  switch (status) {
    case "VERIFIED":
      return "Doğrulandı";
    case "REJECTED":
      return "Reddedildi";
    case "ERROR":
      return "Hata";
    default:
      return "Beklemede";
  }
}

export function kpsTone(status: KpsStatus | null | undefined): "safe" | "caution" | "stop" {
  if (status === "VERIFIED") {
    return "safe";
  }
  if (status === "REJECTED" || status === "ERROR") {
    return "stop";
  }
  return "caution";
}
