import type { LicenseStatus } from "../../services/database.types";
import { atSlot, dateKey, pairIssue, TIME_SLOTS, type BusyWindow } from "../booking/schedule";

import { PNR_PATTERN } from "./pnr";
import { SCHEDULE_MISMATCH } from "./errors";

export function parseInstant(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString() !== value) {
    return null;
  }
  return date;
}

export function describeInstant(date: Date): { key: string; slot: string } | null {
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  const key = dateKey(date);
  const slot = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  if (!TIME_SLOTS.includes(slot)) {
    return null;
  }
  const rebuilt = atSlot(key, slot);
  if (!rebuilt || rebuilt.getTime() !== date.getTime()) {
    return null;
  }
  return { key, slot };
}

export function windowIssue(pickup: Date, dropoff: Date, windows: readonly BusyWindow[], now: Date): string | null {
  const start = describeInstant(pickup);
  const end = describeInstant(dropoff);
  if (!start || !end) {
    return SCHEDULE_MISMATCH;
  }
  return pairIssue(start.key, start.slot, end.key, end.slot, windows, now)?.text ?? null;
}

export function amountParam(amount: number): string {
  const kurus = Math.round(amount * 100);
  const whole = Math.trunc(Math.abs(kurus) / 100);
  const fraction = Math.abs(kurus) % 100;
  const body = fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`;
  return kurus < 0 ? `-${body}` : body;
}

export function formatStamp(date: Date): string {
  const day = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" }).format(date);
  const time = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" }).format(date);
  return `${day} · ${time}`;
}

export function formatDriverPhone(phone: string | null): string {
  if (!phone) {
    return "Telefon profilde yok";
  }
  const digits = phone.replace(/\D/g, "");
  const local =
    digits.startsWith("90") && digits.length === 12
      ? digits.slice(2)
      : digits.startsWith("0") && digits.length === 11
        ? digits.slice(1)
        : digits;
  if (!/^5\d{9}$/.test(local)) {
    return phone;
  }
  return `0${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6, 8)} ${local.slice(8)}`;
}

export function licenseLabel(status: LicenseStatus): string {
  switch (status) {
    case "valid":
      return "Ehliyet geçerli";
    case "pending":
      return "Ehliyet incelemede";
    case "expired":
      return "Ehliyet süresi dolmuş";
    case "missing":
      return "Ehliyet bilgisi eksik";
  }
}

export function licenseTone(status: LicenseStatus): "safe" | "caution" | "stop" {
  if (status === "valid") {
    return "safe";
  }
  if (status === "pending") {
    return "caution";
  }
  return "stop";
}

export type ConfirmationReceipt = {
  pnr: string;
  brand: string;
  model: string;
  pickup: Date;
  dropoff: Date;
  total: number;
};

function cleanLabel(value: string | undefined): string | null {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (text.length < 1 || text.length > 40) {
    return null;
  }
  return text;
}

function parseTotal(value: string | undefined): number | null {
  if (!value || !/^\d+(\.\d{1,2})?$/.test(value)) {
    return null;
  }
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 999_999.99) {
    return null;
  }
  return amount;
}

export function parseConfirmation(input: {
  pnr?: string;
  brand?: string;
  model?: string;
  pickup?: string;
  dropoff?: string;
  total?: string;
}): ConfirmationReceipt | null {
  if (!input.pnr || !PNR_PATTERN.test(input.pnr)) {
    return null;
  }
  const brand = cleanLabel(input.brand);
  const model = cleanLabel(input.model);
  const pickup = parseInstant(input.pickup);
  const dropoff = parseInstant(input.dropoff);
  const total = parseTotal(input.total);
  if (!brand || !model || !pickup || !dropoff || total == null || dropoff.getTime() <= pickup.getTime()) {
    return null;
  }
  return { pnr: input.pnr, brand, model, pickup, dropoff, total };
}
