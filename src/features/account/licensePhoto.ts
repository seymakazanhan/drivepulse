import { z } from "zod";

import {
  compressionPlan,
  isJpegBase64,
  jpegByteLength,
  normalizeBase64,
  parseJpegPayload,
  VISION_MAX_SOURCE_BYTES,
  type JpegPayload,
} from "../vision/image";

import { LICENSE_PHOTO_INVALID } from "./errors";

export const LICENSE_PHOTO_MAX_BYTES = 1_500_000;
const LICENSE_URI_MAX = 28_000_000;

const captureSchema = z.object({
  uri: z.string().trim().min(1).max(LICENSE_URI_MAX),
  width: z.number().int().nonnegative().max(12000),
  height: z.number().int().nonnegative().max(12000),
  mimeType: z.string().trim().max(80).optional(),
  fileSize: z.number().int().positive().max(VISION_MAX_SOURCE_BYTES).optional(),
});

const allowedMime = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"]);

const documentRow = z.object({
  user_id: z.string().uuid(),
  mime_type: z.literal("image/jpeg"),
  byte_length: z.number().int().positive().max(LICENSE_PHOTO_MAX_BYTES),
  image_base64: z.string().min(32).max(2_100_000),
});

export type LicenseCaptureDraft = {
  uri: string;
  width: number;
  height: number;
  mimeType?: string;
  fileSize?: number;
};

export type LicensePhoto = {
  userId: string;
  base64: string;
  byteLength: number;
  previewUri: string;
};

export function licensePhotoPreviewUri(base64: string): string {
  return `data:image/jpeg;base64,${base64}`;
}

export function licenseCompressionPlan(width: number): { resizeWidth: number | null; quality: number } {
  return compressionPlan(width > 0 ? width : 1025);
}

export function parseLicensePhotoDraft(input: {
  uri?: string | null;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  fileSize?: number | null;
}): LicenseCaptureDraft | null {
  const parsed = captureSchema.safeParse({
    uri: input.uri,
    width: input.width ?? 0,
    height: input.height ?? 0,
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

export function parseLicenseJpeg(input: { base64?: string | null; width?: number | null; height?: number | null }): JpegPayload | null {
  return parseJpegPayload(input);
}

export function parseLicenseDocument(row: unknown): LicensePhoto | null {
  const parsed = documentRow.safeParse(row);
  if (!parsed.success) {
    return null;
  }
  const base64 = normalizeBase64(parsed.data.image_base64);
  if (!isJpegBase64(base64)) {
    return null;
  }
  const byteLength = jpegByteLength(base64);
  if (byteLength !== parsed.data.byte_length || byteLength < 32 || byteLength > LICENSE_PHOTO_MAX_BYTES) {
    return null;
  }
  return {
    userId: parsed.data.user_id,
    base64,
    byteLength,
    previewUri: licensePhotoPreviewUri(base64),
  };
}

export function licenseDocumentWrite(userId: string, jpeg: JpegPayload) {
  const accepted = parseLicenseJpeg(jpeg);
  if (!accepted) {
    throw new Error(LICENSE_PHOTO_INVALID);
  }
  return {
    user_id: userId,
    mime_type: "image/jpeg" as const,
    byte_length: accepted.byteLength,
    image_base64: accepted.base64,
  };
}
