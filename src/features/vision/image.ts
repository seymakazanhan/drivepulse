import { z } from "zod";

export const VISION_MAX_WIDTH = 1024;
export const VISION_JPEG_QUALITY = 0.8;
export const VISION_MAX_BYTES = 1_500_000;
export const VISION_MAX_SOURCE_BYTES = 20_000_000;

const captureSchema = z.object({
  uri: z.string().trim().min(1).max(2048),
  width: z.number().int().positive().max(12000),
  height: z.number().int().positive().max(12000),
  mimeType: z.string().trim().max(80).optional(),
  fileSize: z.number().int().positive().max(VISION_MAX_SOURCE_BYTES).optional(),
});

const allowedMime = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"]);

export type CaptureDraft = {
  uri: string;
  width: number;
  height: number;
  mimeType?: string;
  fileSize?: number;
};

export type JpegPayload = {
  base64: string;
  width: number;
  height: number;
  byteLength: number;
};

export function compressionPlan(width: number): { resizeWidth: number | null; quality: number } {
  return {
    resizeWidth: width > VISION_MAX_WIDTH ? VISION_MAX_WIDTH : null,
    quality: VISION_JPEG_QUALITY,
  };
}

export function parseCaptureDraft(input: {
  uri?: string | null;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  fileSize?: number | null;
}): CaptureDraft | null {
  const parsed = captureSchema.safeParse({
    uri: input.uri,
    width: input.width,
    height: input.height,
    mimeType: input.mimeType ?? undefined,
    fileSize: input.fileSize ?? undefined,
  });
  if (!parsed.success) {
    return null;
  }
  const mime = parsed.data.mimeType?.toLowerCase();
  if (mime && !allowedMime.has(mime)) {
    return null;
  }
  return {
    uri: parsed.data.uri,
    width: parsed.data.width,
    height: parsed.data.height,
    mimeType: mime,
    fileSize: parsed.data.fileSize,
  };
}

export function normalizeBase64(value: string): string {
  const trimmed = value.trim();
  const marker = trimmed.indexOf(",");
  const payload = trimmed.startsWith("data:") && marker >= 0 ? trimmed.slice(marker + 1) : trimmed;
  return payload.replace(/\s/g, "");
}

export function jpegByteLength(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function isJpegBase64(base64: string): boolean {
  return /^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(base64) && base64.length % 4 === 0;
}

export function parseJpegPayload(input: { base64?: string | null; width?: number | null; height?: number | null }): JpegPayload | null {
  const base64 = normalizeBase64(input.base64 ?? "");
  const width = input.width ?? 0;
  const height = input.height ?? 0;
  if (!isJpegBase64(base64) || !Number.isInteger(width) || !Number.isInteger(height)) {
    return null;
  }
  if (width < 1 || width > VISION_MAX_WIDTH || height < 1 || height > 12000) {
    return null;
  }
  const byteLength = jpegByteLength(base64);
  if (byteLength < 16 || byteLength > VISION_MAX_BYTES) {
    return null;
  }
  return { base64, width, height, byteLength };
}

export function mediaUrlFor(base64: string, byteLength: number): string {
  let hash = 2166136261;
  const sample = base64.slice(0, 4096);
  for (let index = 0; index < sample.length; index += 1) {
    hash ^= sample.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, "0");
  return `vision://jpeg/${hex}/${byteLength}`;
}
