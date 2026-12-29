import { z } from "zod";

import { decodeJwtRole } from "../auth/jwt";

import { VISION_AUTH, VISION_FAILED, VISION_IMAGE, VISION_NOT_READY, VISION_VEHICLE, DiagnosisFailure } from "./errors";
import { isJpegBase64, jpegByteLength, normalizeBase64, VISION_MAX_BYTES, VISION_MAX_WIDTH } from "./image";
import { jsonFromModel, parseVisionReport, withTirePressure, type VisionReport } from "./report";
import { diagnosisPrompt, parseVehicleRow, type VehicleFacts } from "./vehicle";

export const GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const requestSchema = z.object({
  imageBase64: z.string().trim().min(24).max(2_100_000),
  mimeType: z.literal("image/jpeg"),
  carId: z.string().uuid(),
  bookingId: z.string().uuid(),
  width: z.number().int().positive().max(VISION_MAX_WIDTH),
  height: z.number().int().positive().max(12000),
});

export type DiagnoseRequest = {
  imageBase64: string;
  mimeType: "image/jpeg";
  carId: string;
  bookingId: string;
  width: number;
  height: number;
};

export const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    light_name: { type: "STRING" },
    urgency: { type: "STRING", enum: ["low", "medium", "critical"] },
    explanation: { type: "STRING" },
    immediate_action: { type: "STRING" },
    needed_service_type: { type: "STRING", enum: ["gas_station", "tire_shop", "mechanic", "tow_truck"] },
  },
  required: ["light_name", "urgency", "explanation", "immediate_action", "needed_service_type"],
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type DiagnoseHttpInput = {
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

export { decodeJwtRole };

export function readDiagnoseRequest(input: unknown): DiagnoseRequest | null {
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    return null;
  }
  const imageBase64 = normalizeBase64(parsed.data.imageBase64);
  if (!isJpegBase64(imageBase64)) {
    return null;
  }
  const byteLength = jpegByteLength(imageBase64);
  if (byteLength < 16 || byteLength > VISION_MAX_BYTES) {
    return null;
  }
  return { ...parsed.data, imageBase64 };
}

export function geminiRequestBody(prompt: string, imageBase64: string) {
  return {
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }, { inlineData: { mimeType: "image/jpeg", data: imageBase64 } }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 512,
      responseMimeType: "application/json",
      responseSchema: GEMINI_RESPONSE_SCHEMA,
    },
  };
}

export function textFromGemini(payload: unknown): string | null {
  if (typeof payload !== "object" || payload == null || !("candidates" in payload)) {
    return null;
  }
  const candidates = payload.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return null;
  }
  const content = candidates[0];
  if (typeof content !== "object" || content == null || !("content" in content)) {
    return null;
  }
  const parts = content.content;
  if (typeof parts !== "object" || parts == null || !("parts" in parts) || !Array.isArray(parts.parts)) {
    return null;
  }
  const text = parts.parts
    .flatMap((part: unknown) => {
      if (typeof part === "object" && part != null && "text" in part && typeof part.text === "string") {
        return [part.text];
      }
      return [];
    })
    .join("")
    .trim();
  return text || null;
}

function restBase(url: string): string {
  return `${url.replace(/\/$/, "")}/rest/v1`;
}

export async function loadVehicleFromRest(input: {
  supabaseUrl: string;
  anonKey: string;
  authorization: string;
  carId: string;
  bookingId: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<VehicleFacts | null> {
  const fetchImpl = input.fetchImpl ?? fetch;
  const headers = {
    apikey: input.anonKey,
    Authorization: input.authorization,
    Accept: "application/json",
  };
  const base = restBase(input.supabaseUrl);
  const bookingResponse = await fetchImpl(
    `${base}/bookings?id=eq.${encodeURIComponent(input.bookingId)}&select=id,car_id,status,payment_status,starts_at,ends_at`,
    { headers, signal: input.signal },
  );
  if (bookingResponse.status === 401 || bookingResponse.status === 403) {
    throw new DiagnosisFailure(401, VISION_AUTH);
  }
  if (!bookingResponse.ok) {
    throw new DiagnosisFailure(502, VISION_FAILED);
  }
  const bookings = (await bookingResponse.json()) as unknown;
  const booking = Array.isArray(bookings) ? bookings[0] : null;
  if (typeof booking !== "object" || booking == null || !("car_id" in booking) || booking.car_id !== input.carId) {
    return null;
  }
  const status = "status" in booking ? booking.status : null;
  const payment = "payment_status" in booking ? booking.payment_status : null;
  const startsAt = "starts_at" in booking && typeof booking.starts_at === "string" ? Date.parse(booking.starts_at) : Number.NaN;
  const endsAt = "ends_at" in booking && typeof booking.ends_at === "string" ? Date.parse(booking.ends_at) : Number.NaN;
  const now = Date.now();
  if (
    status !== "active" ||
    payment !== "paid" ||
    !Number.isFinite(startsAt) ||
    !Number.isFinite(endsAt) ||
    startsAt > now ||
    endsAt <= now
  ) {
    return null;
  }
  const carResponse = await fetchImpl(
    `${base}/cars?id=eq.${encodeURIComponent(input.carId)}&select=id,brand,model,year,fuel_type,transmission,recommended_tire_pressure_psi,engine_type,power_hp`,
    { headers, signal: input.signal },
  );
  if (carResponse.status === 401 || carResponse.status === 403) {
    throw new DiagnosisFailure(401, VISION_AUTH);
  }
  if (!carResponse.ok) {
    throw new DiagnosisFailure(502, VISION_FAILED);
  }
  const cars = (await carResponse.json()) as unknown;
  const car = Array.isArray(cars) ? cars[0] : null;
  return parseVehicleRow(car, input.bookingId);
}

async function askGemini(input: {
  apiKey: string;
  vehicle: VehicleFacts;
  imageBase64: string;
  fetchImpl: FetchLike;
  signal?: AbortSignal;
}): Promise<VisionReport> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  const onAbort = () => controller.abort();
  input.signal?.addEventListener("abort", onAbort);
  const prompt = diagnosisPrompt(input.vehicle);
  const body = geminiRequestBody(prompt, input.imageBase64);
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
      console.warn("gemini request failed", response.status);
      throw new DiagnosisFailure(502, VISION_FAILED);
    }
    const payload = (await response.json()) as unknown;
    const text = textFromGemini(payload);
    const report = text ? parseVisionReport(jsonFromModel(text)) : null;
    if (!report) {
      throw new DiagnosisFailure(502, VISION_FAILED);
    }
    return withTirePressure(report, input.vehicle.psi);
  } catch (error) {
    if (input.signal?.aborted) {
      throw abortError();
    }
    if (error instanceof DiagnosisFailure) {
      throw error;
    }
    throw new DiagnosisFailure(502, VISION_FAILED);
  } finally {
    clearTimeout(timer);
    input.signal?.removeEventListener("abort", onAbort);
  }
}

function isAbortLike(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export async function handleDiagnoseHttp(input: DiagnoseHttpInput): Promise<{ status: number; body: { error: string } | VisionReportBody }> {
  try {
    if (input.method !== "POST") {
      throw new DiagnosisFailure(405, VISION_FAILED);
    }
    if ((await decodeJwtRole(input.authorization)) !== "authenticated" || !input.authorization) {
      throw new DiagnosisFailure(401, VISION_AUTH);
    }
    const request = readDiagnoseRequest(input.body);
    if (!request) {
      throw new DiagnosisFailure(400, VISION_IMAGE);
    }
    const apiKey = input.apiKey?.trim() ?? "";
    if (apiKey.length < 10) {
      throw new DiagnosisFailure(503, VISION_NOT_READY);
    }
    if (!input.supabaseUrl.trim() || !input.anonKey.trim()) {
      throw new DiagnosisFailure(503, VISION_NOT_READY);
    }
    throwIfAborted(input.signal);
    const vehicle = await loadVehicleFromRest({
      supabaseUrl: input.supabaseUrl,
      anonKey: input.anonKey,
      authorization: input.authorization,
      carId: request.carId,
      bookingId: request.bookingId,
      fetchImpl: input.fetchImpl,
      signal: input.signal,
    });
    if (!vehicle) {
      throw new DiagnosisFailure(404, VISION_VEHICLE);
    }
    const report = await askGemini({
      apiKey,
      vehicle,
      imageBase64: request.imageBase64,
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
    return { status: 502, body: { error: VISION_FAILED } };
  }
}

type VisionReportBody = {
  light_name: string;
  urgency: VisionReport["urgency"];
  explanation: string;
  immediate_action: string;
  needed_service_type: VisionReport["serviceType"];
};

function toResponse(report: VisionReport): VisionReportBody {
  return {
    light_name: report.lightName,
    urgency: report.urgency,
    explanation: report.explanation,
    immediate_action: report.immediateAction,
    needed_service_type: report.serviceType,
  };
}
