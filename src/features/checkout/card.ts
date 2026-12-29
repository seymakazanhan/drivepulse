import { z } from "zod";

import { fieldMessages } from "../auth/schemas";

const PAN_WIDTH = { plain: 16, amex: 15 } as const;

export type PaymentDraft = {
  number: string;
  expiry: string;
  cvv: string;
  holder: string;
};

export type PaymentVerdict = { approved: true } | { approved: false; fields: Record<string, string> };

export type CardBrand = "Visa" | "Mastercard" | "Amex" | "Troy" | "Kart";

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function luhnValid(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits) || /^0+$/.test(digits)) {
    return false;
  }
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = digits.charCodeAt(index) - 48;
    if (double) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

export function cardBrand(digits: string): CardBrand {
  if (digits.startsWith("9792")) {
    return "Troy";
  }
  if (/^3[47]/.test(digits)) {
    return "Amex";
  }
  if (digits.startsWith("4")) {
    return "Visa";
  }
  if (/^(5[1-5]|2[2-7])/.test(digits)) {
    return "Mastercard";
  }
  return "Kart";
}

export function expectedCvvLength(digits: string): 3 | 4 {
  return /^3[47]\d{13}$/.test(digits) ? 4 : 3;
}

export function formatPanInput(raw: string): string {
  const digits = digitsOnly(raw).slice(0, 19);
  return digits.replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function formatExpiryInput(raw: string): string {
  const digits = digitsOnly(raw).slice(0, 4);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function formatCvvInput(raw: string): string {
  return digitsOnly(raw).slice(0, 4);
}

export function formatHolderInput(raw: string): string {
  return raw.replace(/[^\p{L} .'-]/gu, "").slice(0, 40);
}

export function previewPan(value: string): string {
  const digits = digitsOnly(value).slice(0, 19);
  const amex = /^3[47]/.test(digits);
  const width = amex ? PAN_WIDTH.amex : PAN_WIDTH.plain;
  const length = digits.length > width ? digits.length : width;
  const chars = `${digits}${"•".repeat(length)}`.slice(0, length);
  if (amex && length === PAN_WIDTH.amex) {
    return `${chars.slice(0, 4)} ${chars.slice(4, 10)} ${chars.slice(10)}`;
  }
  return chars.replace(/(.{4})(?=.)/g, "$1 ");
}

export function previewExpiry(value: string): string {
  const text = value.trim();
  return text || "AA/YY";
}

export function previewHolder(value: string): string {
  const text = value.trim();
  return text ? text.toLocaleUpperCase("tr-TR") : "AD SOYAD";
}

function paymentSchema(now: Date) {
  return z
    .object({
      number: z.string(),
      expiry: z.string(),
      cvv: z.string(),
      holder: z.string(),
    })
    .superRefine((value, ctx) => {
      const number = digitsOnly(value.number);
      if (!number) {
        ctx.addIssue({ code: "custom", path: ["number"], message: "Kart numarasını yaz." });
      } else if (number.length < 13 || number.length > 19) {
        ctx.addIssue({ code: "custom", path: ["number"], message: "Kart numarası eksik. 13 ile 19 hane olmalı." });
      } else if (!luhnValid(number)) {
        ctx.addIssue({ code: "custom", path: ["number"], message: "Kart numarası geçersiz. Numarayı kontrol et." });
      }

      const expiry = value.expiry.trim();
      const match = expiry.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
      if (!expiry) {
        ctx.addIssue({ code: "custom", path: ["expiry"], message: "Son kullanma tarihini yaz." });
      } else if (!match) {
        ctx.addIssue({ code: "custom", path: ["expiry"], message: "Son kullanma tarihi AA/YY biçiminde olmalı." });
      } else {
        const month = Number(match[1]);
        const year = 2000 + Number(match[2]);
        const expiresAt = new Date(year, month, 1, 0, 0, 0, 0);
        if (now.getTime() >= expiresAt.getTime()) {
          ctx.addIssue({ code: "custom", path: ["expiry"], message: "Son kullanma tarihi geçmiş." });
        } else if (year > now.getFullYear() + 15) {
          ctx.addIssue({ code: "custom", path: ["expiry"], message: "Son kullanma tarihi çok ileride." });
        }
      }

      const length = expectedCvvLength(number);
      if (!digitsOnly(value.cvv)) {
        ctx.addIssue({ code: "custom", path: ["cvv"], message: "Güvenlik kodunu yaz." });
      } else if (!new RegExp(`^\\d{${length}}$`).test(value.cvv.trim())) {
        ctx.addIssue({ code: "custom", path: ["cvv"], message: `Güvenlik kodu ${length} hane olmalı.` });
      }

      const holder = value.holder.trim();
      const letters = holder.match(/\p{L}/gu)?.length ?? 0;
      if (!holder) {
        ctx.addIssue({ code: "custom", path: ["holder"], message: "Kart üzerindeki adı yaz." });
      } else if (letters < 2 || holder.length > 40 || !/^[\p{L} .'-]+$/u.test(holder)) {
        ctx.addIssue({ code: "custom", path: ["holder"], message: "Ad en az 2 harf olmalı." });
      }
    });
}

export function approvePayment(input: PaymentDraft, now: Date): PaymentVerdict {
  const parsed = paymentSchema(now).safeParse(input);
  if (!parsed.success) {
    return { approved: false, fields: fieldMessages(parsed.error, ["number", "expiry", "cvv", "holder"]) };
  }
  return { approved: true };
}
