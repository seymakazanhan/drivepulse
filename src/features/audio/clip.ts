import { z } from "zod";

export const AUDIO_MIN_MS = 10_000;
export const AUDIO_MAX_MS = 15_000;
export const AUDIO_MAX_ACCEPTED_MS = 16_000;
export const AUDIO_MIN_BYTES = 4_096;
export const AUDIO_MAX_BYTES = 1_500_000;

export type AudioMime = "audio/mp4" | "audio/wav" | "audio/webm";

export type AudioDraft = {
  uri: string;
  mimeType: AudioMime;
  durationMs: number;
};

export type AudioPayload = {
  base64: string;
  mimeType: AudioMime;
  durationMs: number;
  byteLength: number;
};

const draftSchema = z.object({
  uri: z.string().trim().min(1).max(2048),
  mimeType: z.enum(["audio/mp4", "audio/wav", "audio/webm"]),
  durationMs: z.number().int().gte(AUDIO_MIN_MS).lte(AUDIO_MAX_ACCEPTED_MS),
});

const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function canonicalMime(value: string | null | undefined): AudioMime | null {
  const mime = value?.split(";")[0]?.trim().toLowerCase();
  if (mime === "audio/mp4" || mime === "audio/m4a" || mime === "audio/x-m4a" || mime === "audio/aac") {
    return "audio/mp4";
  }
  if (mime === "audio/wav" || mime === "audio/x-wav" || mime === "audio/wave") {
    return "audio/wav";
  }
  if (mime === "audio/webm") {
    return "audio/webm";
  }
  return null;
}

export function mimeFromUri(uri: string): AudioMime | null {
  const clean = uri.split("?")[0]?.toLowerCase() ?? "";
  if (clean.endsWith(".m4a") || clean.endsWith(".mp4") || clean.endsWith(".aac")) {
    return "audio/mp4";
  }
  if (clean.endsWith(".wav")) {
    return "audio/wav";
  }
  if (clean.endsWith(".webm")) {
    return "audio/webm";
  }
  return null;
}

export function normalizeBase64(value: string): string {
  const trimmed = value.trim();
  const marker = trimmed.indexOf(",");
  const payload = trimmed.startsWith("data:") && marker >= 0 ? trimmed.slice(marker + 1) : trimmed;
  return payload.replace(/\s/g, "");
}

export function audioByteLength(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

function decodePrefix(base64: string, byteCount: number): Uint8Array | null {
  if (!B64.test(base64) || base64.length % 4 !== 0) {
    return null;
  }
  const slice = base64.slice(0, Math.ceil(byteCount / 3) * 4);
  try {
    const binary = globalThis.atob(slice);
    const size = Math.min(byteCount, binary.length);
    const bytes = new Uint8Array(size);
    for (let index = 0; index < size; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}

function latin1(bytes: Uint8Array): string {
  let text = "";
  for (let index = 0; index < bytes.length; index += 1) {
    text += String.fromCharCode(bytes[index] ?? 0);
  }
  return text;
}

export function hasAudioSignature(mime: AudioMime, base64: string): boolean {
  const bytes = decodePrefix(base64, 64);
  if (!bytes || bytes.length < 12) {
    return false;
  }
  if (mime === "audio/wav") {
    return latin1(bytes.slice(0, 4)) === "RIFF" && latin1(bytes.slice(8, 12)) === "WAVE";
  }
  if (mime === "audio/webm") {
    return bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  }
  return latin1(bytes).includes("ftyp");
}

export function parseAudioDraft(input: { uri?: string | null; mimeType?: string | null; durationMs?: number | null }): AudioDraft | null {
  const parsed = draftSchema.safeParse({
    uri: input.uri,
    mimeType: canonicalMime(input.mimeType),
    durationMs: input.durationMs,
  });
  return parsed.success ? parsed.data : null;
}

export function parseAudioPayload(input: {
  base64?: string | null;
  mimeType?: string | null;
  durationMs?: number | null;
}): AudioPayload | null {
  const mimeType = canonicalMime(input.mimeType);
  const durationMs = input.durationMs;
  if (!mimeType || !Number.isInteger(durationMs) || durationMs == null) {
    return null;
  }
  if (durationMs < AUDIO_MIN_MS || durationMs > AUDIO_MAX_ACCEPTED_MS) {
    return null;
  }
  const base64 = normalizeBase64(input.base64 ?? "");
  if (!hasAudioSignature(mimeType, base64)) {
    return null;
  }
  const byteLength = audioByteLength(base64);
  if (byteLength < AUDIO_MIN_BYTES || byteLength > AUDIO_MAX_BYTES) {
    return null;
  }
  return { base64, mimeType, durationMs, byteLength };
}

export function mediaUrlFor(base64: string, byteLength: number, mime: AudioMime): string {
  let hash = 2166136261;
  const sample = base64.slice(0, 4096);
  for (let index = 0; index < sample.length; index += 1) {
    hash ^= sample.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  const kind = mime === "audio/wav" ? "wav" : mime === "audio/webm" ? "webm" : "m4a";
  return `audio://${kind}/${hex}/${byteLength}`;
}
