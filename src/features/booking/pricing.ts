import { z } from "zod";

export const INSURANCE_PERCENT = 10;
export const WEEKLY_DISCOUNT_PERCENT = 15;
export const WEEKLY_DISCOUNT_MIN_DAYS = 7;

export const PRICE_RULE =
  "Süre yukarı yuvarlanarak tam güne faturalanır. Sigorta, araç bedelinin %10'udur ve indirime girmez. 7 gün ve üzerinde araç bedeline %15 haftalık indirim uygulanır.";

const quoteInput = z.object({
  dailyPrice: z.number().positive().finite(),
  pickup: z.date(),
  dropoff: z.date(),
});

export type PriceQuote = {
  minutes: number;
  hours: number;
  billableDays: number;
  dailyPrice: number;
  rental: number;
  insurance: number;
  discount: number;
  total: number;
};

function kurus(amount: number): number {
  return Math.round(amount * 100);
}

export function priceQuote(dailyPrice: number, pickup: Date, dropoff: Date): PriceQuote | null {
  const parsed = quoteInput.safeParse({ dailyPrice, pickup, dropoff });
  if (!parsed.success) {
    return null;
  }
  const minutes = Math.round((parsed.data.dropoff.getTime() - parsed.data.pickup.getTime()) / 60000);
  if (minutes <= 0) {
    return null;
  }

  const billableDays = Math.ceil(minutes / (24 * 60));
  const dailyKurus = kurus(parsed.data.dailyPrice);
  const rentalKurus = dailyKurus * billableDays;
  const discountKurus =
    billableDays >= WEEKLY_DISCOUNT_MIN_DAYS ? Math.round((rentalKurus * WEEKLY_DISCOUNT_PERCENT) / 100) : 0;
  const insuranceKurus = Math.round((rentalKurus * INSURANCE_PERCENT) / 100);
  const totalKurus = rentalKurus - discountKurus + insuranceKurus;

  return {
    minutes,
    hours: minutes / 60,
    billableDays,
    dailyPrice: dailyKurus / 100,
    rental: rentalKurus / 100,
    insurance: insuranceKurus / 100,
    discount: discountKurus / 100,
    total: totalKurus / 100,
  };
}

export function formatMoney(value: number): string {
  const amountKurus = kurus(value);
  const amount = new Intl.NumberFormat("tr-TR", {
    minimumFractionDigits: amountKurus % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amountKurus / 100);
  return `${amount} TL`;
}

export function formatElapsed(minutes: number): string {
  const days = Math.floor(minutes / 1440);
  const restMinutes = minutes - days * 1440;
  const hoursText = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 }).format(restMinutes / 60);
  if (days <= 0) {
    return `${hoursText} saat`;
  }
  if (restMinutes === 0) {
    return `${days} gün · ${days * 24} saat`;
  }
  return `${days} gün ${hoursText} saat`;
}

export function formatBillableDays(days: number): string {
  return days === 1 ? "1 gün" : `${days} gün`;
}
