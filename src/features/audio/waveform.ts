import { AUDIO_MAX_MS, AUDIO_MIN_MS } from "./clip";

export const WAVE_BAR_COUNT = 24;

export type RecordClock = {
  label: string;
  hint: string;
  canSend: boolean;
  shouldStop: boolean;
  progress: number;
};

export function restWave(): number[] {
  return Array.from({ length: WAVE_BAR_COUNT }, () => 0.12);
}

export function levelFromMeter(db: number | null | undefined): number {
  if (typeof db !== "number" || !Number.isFinite(db)) {
    return 0.12;
  }
  const quiet = -48;
  const loud = -6;
  const clamped = Math.min(loud, Math.max(quiet, db));
  return 0.12 + ((clamped - quiet) / (loud - quiet)) * 0.88;
}

export function pushWave(previous: readonly number[], level: number): number[] {
  const next = Math.min(1, Math.max(0.08, level));
  const values = previous.length >= WAVE_BAR_COUNT ? previous.slice(previous.length - WAVE_BAR_COUNT + 1) : [...previous];
  values.push(next);
  while (values.length < WAVE_BAR_COUNT) {
    values.unshift(0.12);
  }
  return values.slice(-WAVE_BAR_COUNT);
}

export function recordClock(elapsedMs: number): RecordClock {
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const capped = Math.min(AUDIO_MAX_MS, elapsed);
  const shown = Math.min(15, Math.floor(capped / 1000));
  const label = `00:${String(shown).padStart(2, "0")}`;
  const progress = Math.min(1, capped / AUDIO_MAX_MS);
  if (elapsed >= AUDIO_MAX_MS) {
    return {
      label: "00:15",
      hint: "15 saniye doldu. Kayıt durdu, gönderebilirsin.",
      canSend: true,
      shouldStop: true,
      progress: 1,
    };
  }
  if (elapsed >= AUDIO_MIN_MS) {
    const left = Math.max(1, Math.ceil((AUDIO_MAX_MS - elapsed) / 1000));
    return {
      label,
      hint: `Gönderebilirsin. ${left} sn sonra kayıt kendiliğinden durur.`,
      canSend: true,
      shouldStop: false,
      progress,
    };
  }
  const need = Math.max(1, Math.ceil((AUDIO_MIN_MS - elapsed) / 1000));
  return {
    label,
    hint: `En az 10 saniye. ${need} sn daha tut.`,
    canSend: false,
    shouldStop: false,
    progress,
  };
}
