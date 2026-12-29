import { z } from "zod";

import { formatMoney, type PriceQuote } from "../booking/pricing";

import { DELIVERY_FEE } from "./fulfillment";

export const EXTRAS = [
  {
    id: "fullCoverage",
    label: "Tam Kasko Güvencesi",
    detail: "Hasar muafiyeti bu kiralamada kalkar.",
    billing: "day",
    amount: 220,
  },
  {
    id: "extraDriver",
    label: "Ek Sürücü",
    detail: "İkinci sürücü sözleşmeye eklenir.",
    billing: "day",
    amount: 150,
  },
  {
    id: "babySeat",
    label: "Bebek Koltuğu",
    detail: "Koltuk alışta verilir, teslimde alınır.",
    billing: "once",
    amount: 180,
  },
  {
    id: "snowChains",
    label: "Kar Zinciri",
    detail: "Zincir alışta verilir, teslimde alınır.",
    billing: "once",
    amount: 120,
  },
  {
    id: "miniDamage",
    label: "Mini Hasar Sigortası",
    detail: "Cam, lastik ve küçük göçükler için ek güvence.",
    billing: "day",
    amount: 90,
  },
] as const;

export type ExtraId = (typeof EXTRAS)[number]["id"];

export type ExtraSelection = Record<ExtraId, boolean>;

export const EMPTY_EXTRAS: ExtraSelection = {
  fullCoverage: false,
  extraDriver: false,
  babySeat: false,
  snowChains: false,
  miniDamage: false,
};

const extraSelectionSchema = z.object({
  fullCoverage: z.boolean(),
  extraDriver: z.boolean(),
  babySeat: z.boolean(),
  snowChains: z.boolean().default(false),
  miniDamage: z.boolean().default(false),
});

export type ExtraLine = {
  id: ExtraId;
  label: string;
  amount: number;
};

export type CheckoutCharge = {
  rental: number;
  lines: ExtraLine[];
  delivery: number;
  total: number;
};

function toKurus(amount: number): number {
  return Math.round(amount * 100);
}

export function toggleExtra(selection: ExtraSelection, id: ExtraId): ExtraSelection {
  return { ...selection, [id]: !selection[id] };
}

export function extraRateLabel(extra: (typeof EXTRAS)[number]): string {
  if (extra.billing === "once") {
    return formatMoney(extra.amount);
  }
  return `${formatMoney(extra.amount)} / gün`;
}

export function quoteWithExtras(quote: PriceQuote, selection: ExtraSelection, delivery = false): CheckoutCharge | null {
  const parsed = extraSelectionSchema.safeParse(selection);
  if (!parsed.success || !Number.isInteger(quote.billableDays) || quote.billableDays < 1 || !Number.isFinite(quote.total)) {
    return null;
  }

  const lines = EXTRAS.filter((extra) => parsed.data[extra.id]).map((extra) => ({
    id: extra.id,
    label: extra.label,
    amount: extra.billing === "day" ? extra.amount * quote.billableDays : extra.amount,
  }));
  const deliveryAmount = delivery ? DELIVERY_FEE : 0;
  const total = (toKurus(quote.total) + lines.reduce((sum, line) => sum + toKurus(line.amount), 0) + toKurus(deliveryAmount)) / 100;

  return {
    rental: quote.total,
    lines,
    delivery: deliveryAmount,
    total,
  };
}

export function applyCoupon(charge: CheckoutCharge, discount: number): CheckoutCharge {
  const safe = Number.isFinite(discount) ? Math.min(Math.max(discount, 0), charge.rental) : 0;
  return { ...charge, total: Math.round((charge.total - safe) * 100) / 100 };
}
