import * as FileSystem from "expo-file-system";

import { AUDIO_MAX_BYTES, AUDIO_MAX_ACCEPTED_MS, AUDIO_MIN_BYTES, AUDIO_MIN_MS, parseAudioPayload, type AudioDraft, type AudioPayload } from "./clip";
import { AUDIO_CLIP, AUDIO_LARGE, AUDIO_LONG, AUDIO_SHORT, isFriendlyAudioError } from "./errors";

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

async function readFallback(uri: string): Promise<string> {
  const response = await fetch(uri);
  if (!response.ok) {
    throw new Error(AUDIO_CLIP);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > AUDIO_MAX_BYTES) {
    throw new Error(AUDIO_LARGE);
  }
  if (bytes.byteLength < AUDIO_MIN_BYTES) {
    throw new Error(AUDIO_CLIP);
  }
  return bytesToBase64(bytes);
}

export async function prepareClip(draft: AudioDraft): Promise<AudioPayload> {
  let base64 = "";
  try {
    const info = await FileSystem.getInfoAsync(draft.uri);
    if (info.exists && "size" in info && typeof info.size === "number") {
      if (info.size > AUDIO_MAX_BYTES) {
        throw new Error(AUDIO_LARGE);
      }
      if (info.size < AUDIO_MIN_BYTES) {
        throw new Error(AUDIO_CLIP);
      }
      base64 = await FileSystem.readAsStringAsync(draft.uri, { encoding: FileSystem.EncodingType.Base64 });
    } else {
      base64 = await readFallback(draft.uri);
    }
  } catch (error) {
    if (error instanceof Error && isFriendlyAudioError(error.message)) {
      throw error;
    }
    base64 = await readFallback(draft.uri);
  }
  const payload = parseAudioPayload({
    base64,
    mimeType: draft.mimeType,
    durationMs: draft.durationMs,
  });
  if (!payload) {
    if (draft.durationMs < AUDIO_MIN_MS) {
      throw new Error(AUDIO_SHORT);
    }
    if (draft.durationMs > AUDIO_MAX_ACCEPTED_MS) {
      throw new Error(AUDIO_LONG);
    }
    throw new Error(AUDIO_CLIP);
  }
  return payload;
}
