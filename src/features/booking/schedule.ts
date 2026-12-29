import { z } from "zod";

export const PAST_DAY_REASON = "Geçmiş bir tarih seçilemez.";
export const DAY_CLOSED_REASON = "Bu günün kiralama saatleri kapandı.";
export const BUSY_DAY_REASON = "Bu gün dolu. Araç o tarihte başka bir rezervasyonda.";
export const RANGE_BUSY_REASON = "Bu aralık dolu bir rezervasyona denk geliyor. Başka tarihler seç.";
export const PAST_TIME_REASON = "Bu saat geçti. İleride bir saat seç.";
export const ORDER_REASON = "Teslim saati alıştan sonra olmalı.";
export const SLOT_BUSY_REASON = "Bu saat dolu. Araç o saatte rezervede.";
export const DATE_FIRST_REASON = "Önce alış ve teslim tarihini seç.";
export const CLOSED_MONTH_REASON = "Geçmiş bir ay seçilemez.";
export const FAR_MONTH_REASON = "En fazla bir yıl sonrası seçilebilir.";
export const INVALID_SLOT_REASON = "Saat dilimi geçersiz.";

export const OPEN_MINUTES = 8 * 60;
export const CLOSE_MINUTES = 20 * 60;
export const SLOT_STEP_MINUTES = 30;
export const DEFAULT_SLOT = "10:00";
export const WEEKDAYS = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"] as const;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SLOT_PATTERN = /^([01]\d|2[0-3]):(00|30)$/;

const windowSchema = z.object({
  pickupKey: z.string().regex(DAY_PATTERN),
  dropoffKey: z.string().regex(DAY_PATTERN),
  pickupTime: z.string().regex(SLOT_PATTERN),
  dropoffTime: z.string().regex(SLOT_PATTERN),
});

export type BusyWindow = {
  startsAt: number;
  endsAt: number;
};

export type ScheduleNotice = {
  tone: "caution" | "stop";
  text: string;
};

export type DayKind = "past" | "closed" | "busy" | "open";

export type SlotState = {
  slot: string;
  enabled: boolean;
  selected: boolean;
  reason: ScheduleNotice | null;
};

export const TIME_SLOTS: readonly string[] = Array.from(
  { length: (CLOSE_MINUTES - OPEN_MINUTES) / SLOT_STEP_MINUTES + 1 },
  (_, index) => {
    const total = OPEN_MINUTES + index * SLOT_STEP_MINUTES;
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  },
);

export function dateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function formatMonthTitle(year: number, month: number): string {
  const raw = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric" }).format(new Date(year, month, 1));
  return raw.charAt(0).toLocaleUpperCase("tr-TR") + raw.slice(1);
}

export function formatDayLabel(key: string): string {
  const [year, month, day] = key.split("-").map(Number);
  if (!year || !month || !day) {
    return key;
  }
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long" }).format(new Date(year, month - 1, day));
}

export function monthCells(year: number, month: number): Array<{ key: string; day: number } | null> {
  const first = new Date(year, month, 1);
  const pad = (first.getDay() + 6) % 7;
  const count = new Date(year, month + 1, 0).getDate();
  const cells: Array<{ key: string; day: number } | null> = [];
  for (let index = 0; index < pad; index += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= count; day += 1) {
    const date = new Date(year, month, day);
    cells.push({ key: dateKey(date), day });
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function toWindows(rows: readonly { startsAt: string; endsAt: string }[]): BusyWindow[] | null {
  const windows: BusyWindow[] = [];
  for (const row of rows) {
    const startsAt = new Date(row.startsAt).getTime();
    const endsAt = new Date(row.endsAt).getTime();
    if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt) {
      return null;
    }
    windows.push({ startsAt, endsAt });
  }
  return windows;
}

function slotMinutes(slot: string): number | null {
  const match = SLOT_PATTERN.exec(slot);
  if (!match?.[1] || !match[2]) {
    return null;
  }
  const total = Number(match[1]) * 60 + Number(match[2]);
  if (total < OPEN_MINUTES || total > CLOSE_MINUTES) {
    return null;
  }
  return total;
}

export function atSlot(day: string, slot: string): Date | null {
  if (!DAY_PATTERN.test(day)) {
    return null;
  }
  const minutes = slotMinutes(slot);
  if (minutes == null) {
    return null;
  }
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  if (!year || !month || !dayOfMonth) {
    return null;
  }
  const date = new Date(year, month - 1, dayOfMonth, Math.floor(minutes / 60), minutes % 60, 0, 0);
  return dateKey(date) === day ? date : null;
}

export function isOccupied(windows: readonly BusyWindow[], instant: number): boolean {
  return windows.some((window) => instant >= window.startsAt && instant < window.endsAt);
}

export function isStrictlyInside(windows: readonly BusyWindow[], instant: number): boolean {
  return windows.some((window) => instant > window.startsAt && instant < window.endsAt);
}

export function overlaps(windows: readonly BusyWindow[], start: number, end: number): boolean {
  return windows.some((window) => start < window.endsAt && end > window.startsAt);
}

export function dayAvailability(day: string, windows: readonly BusyWindow[], now: Date): DayKind {
  if (!DAY_PATTERN.test(day) || day < dateKey(now)) {
    return "past";
  }
  let upcoming = 0;
  let usable = 0;
  for (const slot of TIME_SLOTS) {
    const instant = atSlot(day, slot);
    if (!instant || instant.getTime() <= now.getTime()) {
      continue;
    }
    upcoming += 1;
    if (!isStrictlyInside(windows, instant.getTime())) {
      usable += 1;
    }
  }
  if (upcoming === 0) {
    return "closed";
  }
  return usable === 0 ? "busy" : "open";
}

function caution(text: string): ScheduleNotice {
  return { tone: "caution", text };
}

function stop(text: string): ScheduleNotice {
  return { tone: "stop", text };
}

export function pairIssue(
  pickupKey: string,
  pickupSlot: string,
  dropoffKey: string,
  dropoffSlot: string,
  windows: readonly BusyWindow[],
  now: Date,
): ScheduleNotice | null {
  const parsed = windowSchema.safeParse({
    pickupKey,
    dropoffKey,
    pickupTime: pickupSlot,
    dropoffTime: dropoffSlot,
  });
  const pickup = parsed.success ? atSlot(parsed.data.pickupKey, parsed.data.pickupTime) : null;
  const dropoff = parsed.success ? atSlot(parsed.data.dropoffKey, parsed.data.dropoffTime) : null;
  if (!pickup || !dropoff) {
    return caution(INVALID_SLOT_REASON);
  }
  if (pickup.getTime() <= now.getTime()) {
    return caution(PAST_TIME_REASON);
  }
  if (dropoff.getTime() <= pickup.getTime()) {
    return caution(ORDER_REASON);
  }
  if (isOccupied(windows, pickup.getTime())) {
    return stop(SLOT_BUSY_REASON);
  }
  if (isStrictlyInside(windows, dropoff.getTime())) {
    return stop(SLOT_BUSY_REASON);
  }
  if (overlaps(windows, pickup.getTime(), dropoff.getTime())) {
    return stop(RANGE_BUSY_REASON);
  }
  return null;
}

function unique(slots: readonly string[]): string[] {
  return [...new Set(slots)];
}

function dropoffOrder(pickupKey: string, dropoffKey: string, pickupSlot: string): string[] {
  if (pickupKey !== dropoffKey) {
    return unique([pickupSlot, DEFAULT_SLOT, ...TIME_SLOTS]);
  }
  const pickup = slotMinutes(pickupSlot);
  const later = TIME_SLOTS.filter((slot) => slot > pickupSlot);
  if (pickup == null) {
    return later;
  }
  const longer = later.filter((slot) => {
    const minutes = slotMinutes(slot);
    return minutes != null && minutes - pickup >= 8 * 60;
  });
  const shorter = later.filter((slot) => !longer.includes(slot)).reverse();
  return [...longer, ...shorter];
}

export function preferredPair(
  pickupKey: string,
  dropoffKey: string,
  windows: readonly BusyWindow[],
  now: Date,
): { pickup: string; dropoff: string } | null {
  const pickups = unique([...TIME_SLOTS.filter((slot) => slot >= DEFAULT_SLOT), ...TIME_SLOTS]);
  for (const pickupSlot of pickups) {
    for (const dropoffSlot of dropoffOrder(pickupKey, dropoffKey, pickupSlot)) {
      if (!pairIssue(pickupKey, pickupSlot, dropoffKey, dropoffSlot, windows, now)) {
        return { pickup: pickupSlot, dropoff: dropoffSlot };
      }
    }
  }
  return null;
}

export function hasValidPair(
  pickupKey: string,
  dropoffKey: string,
  windows: readonly BusyWindow[],
  now: Date,
): boolean {
  return preferredPair(pickupKey, dropoffKey, windows, now) != null;
}

export function pressDay(
  pickupKey: string | null,
  dropoffKey: string | null,
  key: string,
  windows: readonly BusyWindow[],
  now: Date,
): { pickupKey: string | null; dropoffKey: string | null; notice: ScheduleNotice | null } {
  const kind = dayAvailability(key, windows, now);
  if (kind === "past") {
    return { pickupKey, dropoffKey, notice: caution(PAST_DAY_REASON) };
  }
  if (kind === "closed") {
    return { pickupKey, dropoffKey, notice: caution(DAY_CLOSED_REASON) };
  }
  if (kind === "busy") {
    return { pickupKey, dropoffKey, notice: stop(BUSY_DAY_REASON) };
  }
  if (!pickupKey || dropoffKey) {
    return { pickupKey: key, dropoffKey: null, notice: null };
  }
  if (key < pickupKey) {
    return { pickupKey: key, dropoffKey: null, notice: null };
  }
  if (!hasValidPair(pickupKey, key, windows, now)) {
    return { pickupKey, dropoffKey, notice: stop(RANGE_BUSY_REASON) };
  }
  return { pickupKey, dropoffKey: key, notice: null };
}

export function changePickupSlot(
  pickupKey: string,
  slot: string,
  dropoffKey: string,
  dropoffSlot: string,
  windows: readonly BusyWindow[],
  now: Date,
): { pickup: string; dropoff: string; notice: ScheduleNotice | null } {
  if (!pairIssue(pickupKey, slot, dropoffKey, dropoffSlot, windows, now)) {
    return { pickup: slot, dropoff: dropoffSlot, notice: null };
  }
  const alternative = TIME_SLOTS.find((candidate) => !pairIssue(pickupKey, slot, dropoffKey, candidate, windows, now));
  if (alternative) {
    return { pickup: slot, dropoff: alternative, notice: null };
  }
  const issue = pairIssue(pickupKey, slot, dropoffKey, dropoffSlot, windows, now);
  return { pickup: pickupKey, dropoff: dropoffSlot, notice: issue };
}

export function changeDropoffSlot(
  pickupKey: string,
  pickupSlot: string,
  dropoffKey: string,
  slot: string,
  current: string,
  windows: readonly BusyWindow[],
  now: Date,
): { dropoff: string; notice: ScheduleNotice | null } {
  const issue = pairIssue(pickupKey, pickupSlot, dropoffKey, slot, windows, now);
  if (issue) {
    return { dropoff: current, notice: issue };
  }
  return { dropoff: slot, notice: null };
}

export function pickupSlotState(
  pickupKey: string | null,
  dropoffKey: string | null,
  pickupTime: string,
  dropoffTime: string,
  windows: readonly BusyWindow[],
  now: Date,
): SlotState[] {
  return TIME_SLOTS.map((slot) => {
    if (!pickupKey || !dropoffKey) {
      return { slot, enabled: false, selected: slot === pickupTime, reason: caution(DATE_FIRST_REASON) };
    }
    const direct = pairIssue(pickupKey, slot, dropoffKey, dropoffTime, windows, now);
    if (!direct) {
      return { slot, enabled: true, selected: slot === pickupTime, reason: null };
    }
    const alternative = TIME_SLOTS.some((candidate) => !pairIssue(pickupKey, slot, dropoffKey, candidate, windows, now));
    return {
      slot,
      enabled: alternative,
      selected: slot === pickupTime,
      reason: alternative ? null : direct,
    };
  });
}

export function dropoffSlotState(
  pickupKey: string | null,
  dropoffKey: string | null,
  pickupTime: string,
  dropoffTime: string,
  windows: readonly BusyWindow[],
  now: Date,
): SlotState[] {
  return TIME_SLOTS.map((slot) => {
    if (!pickupKey || !dropoffKey) {
      return { slot, enabled: false, selected: slot === dropoffTime, reason: caution(DATE_FIRST_REASON) };
    }
    const issue = pairIssue(pickupKey, pickupTime, dropoffKey, slot, windows, now);
    return { slot, enabled: !issue, selected: slot === dropoffTime, reason: issue };
  });
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number,
  now: Date,
): { year: number; month: number; notice: ScheduleNotice | null } {
  const target = year * 12 + month + delta;
  const current = now.getFullYear() * 12 + now.getMonth();
  if (target < current) {
    return { year, month, notice: caution(CLOSED_MONTH_REASON) };
  }
  if (target > current + 12) {
    return { year, month, notice: caution(FAR_MONTH_REASON) };
  }
  return { year: Math.floor(target / 12), month: target % 12, notice: null };
}

export function selectionRole(
  key: string,
  pickupKey: string | null,
  dropoffKey: string | null,
): "single" | "start" | "end" | "middle" | null {
  if (!pickupKey || key.length === 0) {
    return null;
  }
  if (!dropoffKey) {
    return key === pickupKey ? "single" : null;
  }
  const [start, end] = pickupKey <= dropoffKey ? [pickupKey, dropoffKey] : [dropoffKey, pickupKey];
  if (key === start && key === end) {
    return "single";
  }
  if (key === start) {
    return "start";
  }
  if (key === end) {
    return "end";
  }
  if (key > start && key < end) {
    return "middle";
  }
  return null;
}
