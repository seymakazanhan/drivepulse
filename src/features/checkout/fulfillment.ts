import { z } from "zod";

import { PICKUP_CITY } from "../cars/greeting";
import { formatMoney } from "../booking/pricing";

export const DELIVERY_FEE = 450;
export const PICKUP_POINT = `${PICKUP_CITY} DrivePulse teslim noktası`;

export const FULFILLMENTS = [
  {
    id: "pickup",
    label: "Gel al",
    detail: "Aracı teslim noktasından kendin alırsın.",
    fee: 0,
  },
  {
    id: "delivery",
    label: "Ayağına gelsin",
    detail: "Araç, yazdığın adrese getirilir.",
    fee: DELIVERY_FEE,
  },
] as const;

export type FulfillmentMode = (typeof FULFILLMENTS)[number]["id"];

export const fulfillmentSchema = z.object({
  mode: z.enum(["pickup", "delivery"]),
  address: z.string().trim().max(180),
});

export type FulfillmentInput = z.infer<typeof fulfillmentSchema>;

export function fulfillmentIssue(input: FulfillmentInput): string | null {
  if (input.mode === "pickup") {
    return null;
  }
  if (input.address.length < 10) {
    return "Teslim adresini mahalle ve sokakla birlikte yaz.";
  }
  return null;
}

export function fulfillmentLabel(mode: FulfillmentMode): string {
  return mode === "delivery" ? "Ayağına gelsin" : "Gel al";
}

export function fulfillmentDetail(mode: FulfillmentMode, address: string | null): string {
  if (mode === "delivery") {
    return address?.trim() || "Adres kaydı yok";
  }
  return PICKUP_POINT;
}

export function fulfillmentFee(mode: FulfillmentMode): number {
  return mode === "delivery" ? DELIVERY_FEE : 0;
}

export function fulfillmentFeeLabel(mode: FulfillmentMode): string {
  const fee = fulfillmentFee(mode);
  return fee === 0 ? "Ücretsiz" : formatMoney(fee);
}
