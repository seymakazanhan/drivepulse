import { z } from "zod";

import { getSupabase, getSupabaseConfig, SupabaseConfigError } from "../../services/supabase";
import { isJpegBase64, jpegByteLength, normalizeBase64, type JpegPayload } from "../vision/image";

import { LICENSE_PHOTO_INVALID } from "./errors";
import { licensePhotoPreviewUri } from "./licensePhoto";

export const IDENTITY_LOAD_ERROR = "Kimlik belgeleri şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
export const IDENTITY_SAVE_ERROR = "Belge şu an kaydedilemedi. Fotoğrafı kontrol edip yeniden dene.";
export const IDENTITY_AUTH = "Oturumun kapandı. Giriş yapıp belgeleri yeniden yükle.";
export const IDENTITY_DENIED = "Bu belgeyi yalnızca hesap sahibi ve yönetici görebilir.";

export type IdentityKind = "license_front" | "license_back" | "id_photo";

export type IdentityPreview = {
  kind: IdentityKind;
  previewUri: string;
};

const KINDS: IdentityKind[] = ["license_front", "license_back", "id_photo"];

const statusSchema = z.object({
  documents: z.array(z.object({ kind: z.enum(["license_front", "license_back", "id_photo"]), updated_at: z.string() })),
});

const documentSchema = z.object({
  kind: z.enum(["license_front", "license_back", "id_photo"]),
  mime_type: z.literal("image/jpeg"),
  image_base64: z.string().min(32),
});

async function token(): Promise<{ url: string; anonKey: string; access: string }> {
  const { url, anonKey } = getSupabaseConfig();
  const session = await getSupabase().auth.getSession();
  const access = session.data.session?.access_token;
  if (!access) {
    throw new Error(IDENTITY_AUTH);
  }
  return { url, anonKey, access };
}

async function invoke(body: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
  const { url, anonKey, access } = await token();
  const response = await fetch(`${url}/functions/v1/identity-document`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${access}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === "object" && typeof (payload as { error?: unknown }).error === "string"
      ? (payload as { error: string }).error
      : IDENTITY_LOAD_ERROR;
    throw new Error(message);
  }
  return payload;
}

export async function fetchIdentityStatus(userId?: string, signal?: AbortSignal): Promise<IdentityKind[]> {
  try {
    const payload = await invoke({ action: "status", ...(userId ? { user_id: userId } : {}) }, signal);
    const parsed = statusSchema.safeParse(payload);
    if (!parsed.success) {
      throw new Error(IDENTITY_LOAD_ERROR);
    }
    return parsed.data.documents.map((item) => item.kind);
  } catch (error) {
    if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    if (error instanceof Error && error.message) {
      throw error;
    }
    throw new Error(IDENTITY_LOAD_ERROR);
  }
}

export async function readIdentityDocument(kind: IdentityKind, userId?: string, signal?: AbortSignal): Promise<IdentityPreview | null> {
  try {
    const payload = await invoke({ action: "read", kind, ...(userId ? { user_id: userId } : {}) }, signal);
    if (payload && typeof payload === "object" && "error" in payload) {
      return null;
    }
    const parsed = documentSchema.safeParse(payload);
    if (!parsed.success) {
      return null;
    }
    const base64 = normalizeBase64(parsed.data.image_base64);
    if (!isJpegBase64(base64)) {
      return null;
    }
    return { kind: parsed.data.kind, previewUri: licensePhotoPreviewUri(base64) };
  } catch (error) {
    if (error instanceof Error && error.message.includes("henüz yüklenmedi")) {
      return null;
    }
    if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    if (error instanceof Error && error.message) {
      throw error;
    }
    throw new Error(IDENTITY_LOAD_ERROR);
  }
}

export async function saveIdentityDocument(kind: IdentityKind, jpeg: JpegPayload, signal?: AbortSignal): Promise<void> {
  try {
    const base64 = normalizeBase64(jpeg.base64);
    const byteLength = jpegByteLength(base64);
    if (!isJpegBase64(base64) || byteLength < 32) {
      throw new Error(LICENSE_PHOTO_INVALID);
    }
    await invoke({ action: "write", kind, image_base64: base64, byte_length: byteLength, mime_type: "image/jpeg" }, signal);
  } catch (error) {
    if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    if (error instanceof Error && error.message) {
      throw error;
    }
    throw new Error(IDENTITY_SAVE_ERROR);
  }
}

export async function fetchIdentityPreviews(userId?: string, signal?: AbortSignal): Promise<Partial<Record<IdentityKind, string>>> {
  const present = await fetchIdentityStatus(userId, signal);
  const previews: Partial<Record<IdentityKind, string>> = {};
  for (const kind of KINDS) {
    if (!present.includes(kind)) {
      continue;
    }
    const document = await readIdentityDocument(kind, userId, signal);
    if (document) {
      previews[kind] = document.previewUri;
    }
  }
  return previews;
}
