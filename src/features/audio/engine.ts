import { z } from "zod";

import { DiagnosisFailure } from "../vision/errors";
import { decodeJwtRole, loadVehicleFromRest, textFromGemini } from "../vision/engine";
import type { VehicleFacts } from "../vision/vehicle";

import { AUDIO_MAX_ACCEPTED_MS, AUDIO_MAX_BYTES, AUDIO_MIN_MS, audioByteLength, hasAudioSignature, normalizeBase64, type AudioMime } from "./clip";
import { AUDIO_AUTH, AUDIO_CLIP, AUDIO_FAILED, AUDIO_NOT_READY, AUDIO_VEHICLE } from "./errors";
import { acousticPrompt } from "./prompt";
import { jsonFromModel, parseAcousticReport, type AcousticReport } from "./report";

export const GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const requestSchema = z.object({
  audioBase64: z.string().trim().min(32).max(2_000_000),
  mimeType: z.enum(["audio/mp4", "audio/wav", "audio/webm"]),
  durationMs: z.number().int().gte(AUDIO_MIN_MS).lte(AUDIO_MAX_ACCEPTED_MS),
  carId: z.string().uuid(),
  bookingId: z.string().uuid(),
});

export type SoundRequest = {
  audioBase64: string;
  mimeType: AudioMime;
  durationMs: number;
  carId: string;
  bookingId: string;
};

export const GEMINI_AUDIO_SCHEMA = {
  type: "OBJECT",
  properties: {
    sound_name: { type: "STRING" },
    urgency: { type: "STRING", enum: ["low", "medium", "critical"] },
    explanation: { type: "STRING" },
    immediate_action: { type: "STRING" },
    needed_service_type: { type: "STRING", enum: ["gas_station", "tire_shop", "mechanic", "tow_truck"] },
    can_continue: { type: "BOOLEAN" },
    findings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          source: { type: "STRING" },
          probability: { type: "INTEGER" },
        },
        required: ["source", "probability"],
      },
    },
  },
  required: ["sound_name", "urgency", "explanation", "immediate_action", "needed_service_type", "can_continue", "findings"],
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type SoundHttpInput = {
  method: string;
  authorization: string | null;
  body: unknown;
  apiKey: string | undefined;
  supabaseUrl: string;
  anonKey: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
};

function abortError(): Error {
  const error = new Error("The operation was aborted.");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw abortError();
  }
}

export function readSoundRequest(input: unknown): SoundRequest | null {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    return null;
  }
  const audioBase64 = normalizeBase64(parsed.data.audioBase64);
  if (!hasAudioSignature(parsed.data.mimeType, audioBase64)) {
    return null;
  }
  const byteLength = audioByteLength(audioBase64);
  if (byteLength < 4_096 || byteLength > AUDIO_MAX_BYTES) {
    return null;
  }
  return { ...parsed.data, audioBase64 };
}

export function geminiAudioBody(prompt: string, audioBase64: string, mimeType: AudioMime) {
  return {
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }, { inlineData: { mimeType, data: audioBase64 } }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 768,
      responseMimeType: "application/json",
      responseSchema: GEMINI_AUDIO_SCHEMA,
    },
  };
}

function remapVehicleFailure(error: unknown): never {
  if (error instanceof DiagnosisFailure) {
    if (error.status === 401) {
      throw new DiagnosisFailure(401, AUDIO_AUTH);
    }
    throw new DiagnosisFailure(502, AUDIO_FAILED);
  }
  throw error;
}

async function askGemini(input: {
  apiKey: string;
  vehicle: VehicleFacts;
  audioBase64: string;
  mimeType: AudioMime;
  fetchImpl: FetchLike;
  signal?: AbortSignal;
}): Promise<AcousticReport> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  const onAbort = () => controller.abort();
  input.signal?.addEventListener("abort", onAbort);
  const prompt = acousticPrompt(input.vehicle);
  const body = geminiAudioBody(prompt, input.audioBase64, input.mimeType);
  try {
    throwIfAborted(input.signal);
    const response = await input.fetchImpl(GEMINI_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": input.apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      console.warn("gemini audio request failed", response.status);
      throw new DiagnosisFailure(502, AUDIO_FAILED);
    }
    const payload = (await response.json()) as unknown;
    const text = textFromGemini(payload);
    const report = text ? parseAcousticReport(jsonFromModel(text)) : null;
    if (!report) {
      throw new DiagnosisFailure(502, AUDIO_FAILED);
    }
    return report;
  } catch (error) {
    if (input.signal?.aborted) {
      throw abortError();
    }
    if (error instanceof DiagnosisFailure) {
      throw error;
    }
    throw new DiagnosisFailure(502, AUDIO_FAILED);
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onAbort);
  }
}

function isAbortLike(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export async function handleDiagnoseHttp(input: SoundHttpInput): Promise<{ status: number; body: { error: string } | AcousticReportBody }> {
  try {
    if (input.method !== "POST") {
      throw new DiagnosisFailure(405, AUDIO_FAILED);
    }
    if ((await decodeJwtRole(input.authorization)) !== "authenticated" || !input.authorization) {
      throw new DiagnosisFailure(401, AUDIO_AUTH);
    }
    const request = readSoundRequest(input.body);
    if (!request) {
      throw new DiagnosisFailure(400, AUDIO_CLIP);
    }
    const apiKey = input.apiKey?.trim() ?? "";
    if (apiKey.length < 10) {
      throw new DiagnosisFailure(503, AUDIO_NOT_READY);
    }
    if (!input.supabaseUrl.trim() || !input.anonKey.trim()) {
      throw new DiagnosisFailure(503, AUDIO_NOT_READY);
    }
    throwIfAborted(input.signal);
    let vehicle: VehicleFacts | null;
    try {
      vehicle = await loadVehicleFromRest({
        supabaseUrl: input.supabaseUrl,
        anonKey: input.anonKey,
        authorization: input.authorization,
        carId: request.carId,
        bookingId: request.bookingId,
        fetchImpl: input.fetchImpl,
        signal: input.signal,
      });
    } catch (error) {
      remapVehicleFailure(error);
    }
    if (!vehicle) {
      throw new DiagnosisFailure(404, AUDIO_VEHICLE);
    }
    const report = await askGemini({
      apiKey,
      vehicle,
      audioBase64: request.audioBase64,
      mimeType: request.mimeType,
      fetchImpl: input.fetchImpl ?? fetch,
      signal: input.signal,
    });
    return { status: 200, body: toResponse(report) };
  } catch (error) {
    if (isAbortLike(error)) {
      throw error;
    }
    if (error instanceof DiagnosisFailure) {
      return { status: error.status, body: { error: error.message } };
    }
    return { status: 502, body: { error: AUDIO_FAILED } };
  }
}

type AcousticReportBody = {
  sound_name: string;
  urgency: AcousticReport["urgency"];
  explanation: string;
  immediate_action: string;
  needed_service_type: AcousticReport["serviceType"];
  can_continue: boolean;
  findings: AcousticReport["findings"];
};

function toResponse(report: AcousticReport): AcousticReportBody {
  return {
    sound_name: report.soundName,
    urgency: report.urgency,
    explanation: report.explanation,
    immediate_action: report.immediateAction,
    needed_service_type: report.serviceType,
    can_continue: report.canContinue,
    findings: report.findings,
  };
}

export { decodeJwtRole };
