import { z } from "zod";

import type { DiagnosticUrgency, ServiceType } from "../../services/database.types";
import type { VehicleFacts } from "../vision/vehicle";

import { mediaUrlFor, type AudioPayload } from "./clip";

const findingSchema = z.object({
  source: z.string().trim().min(2).max(80),
  probability: z.number().int().gte(1).lte(95),
});

const rawReport = z.object({
  sound_name: z.string().trim().min(1).max(200),
  urgency: z.enum(["low", "medium", "critical"]),
  explanation: z.string().trim().min(1).max(8000),
  immediate_action: z.string().trim().min(1).max(2000),
  needed_service_type: z.enum(["gas_station", "tire_shop", "mechanic", "tow_truck"]),
  can_continue: z.boolean().optional(),
  findings: z.array(findingSchema).min(2).max(3),
});

export type Finding = {
  source: string;
  probability: number;
};

export type AcousticReport = {
  soundName: string;
  urgency: DiagnosticUrgency;
  explanation: string;
  immediateAction: string;
  serviceType: ServiceType;
  canContinue: boolean;
  findings: Finding[];
};

export type ResultCard = {
  id: "urgency" | "meaning" | "action";
  title: string;
  body: string;
};

function calm(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

function scaleToHundred(values: readonly number[]): number[] | null {
  const sum = values.reduce((total, value) => total + value, 0);
  if (sum < 40 || sum > 160) {
    return null;
  }
  if (sum === 100) {
    return [...values];
  }
  const exact = values.map((value) => (value * 100) / sum);
  const scaled = exact.map((value) => Math.floor(value));
  let remainder = 100 - scaled.reduce((total, value) => total + value, 0);
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index);
  for (const item of order) {
    if (remainder <= 0) {
      break;
    }
    scaled[item.index] = (scaled[item.index] ?? 0) + 1;
    remainder -= 1;
  }
  if (scaled.some((value) => value < 1 || value > 95)) {
    return null;
  }
  return scaled;
}

function normalizeFindings(items: { source: string; probability: number }[]): Finding[] | null {
  const seen = new Set<string>();
  for (const item of items) {
    const key = item.source.toLocaleLowerCase("tr-TR");
    if (seen.has(key)) {
      return null;
    }
    seen.add(key);
  }
  const scaled = scaleToHundred(items.map((item) => item.probability));
  if (!scaled) {
    return null;
  }
  return items
    .map((item, index) => ({ source: item.source, probability: scaled[index] ?? 0 }))
    .sort((left, right) => right.probability - left.probability || left.source.localeCompare(right.source, "tr"));
}

export function safetyCopy(urgency: DiagnosticUrgency): string {
  switch (urgency) {
    case "low":
      return "Güvenli. Sürüşe devam edebilirsin.";
    case "medium":
      return "Dikkat. Kısa süre devam edebilirsin; bugün servise git.";
    case "critical":
      return "Hemen dur. Sürüşe devam etme, aracı güvenli bir yere çek.";
  }
}

export function probabilitySentence(findings: readonly Finding[]): string {
  const parts = findings.map((item) => `${item.source} yüzde ${item.probability}`);
  return `Olası kaynaklar: ${parts.join(", ")}.`;
}

function withSafety(action: string, urgency: DiagnosticUrgency): string {
  if (action.toLocaleLowerCase("tr-TR").includes("devam")) {
    return action;
  }
  const safety = safetyCopy(urgency);
  const room = Math.max(500 - safety.length - 1, 0);
  return `${action.slice(0, room).trim()} ${safety}`.trim();
}

export function parseAcousticReport(input: unknown): AcousticReport | null {
  const parsed = rawReport.safeParse(input);
  if (!parsed.success) {
    return null;
  }
  const findings = normalizeFindings(parsed.data.findings);
  const soundName = calm(parsed.data.sound_name, 120);
  const explanation = calm(parsed.data.explanation, 600);
  const immediateAction = withSafety(calm(parsed.data.immediate_action, 320), parsed.data.urgency);
  if (!findings || !soundName || !explanation || !immediateAction || immediateAction.length > 500) {
    return null;
  }
  return {
    soundName,
    urgency: parsed.data.urgency,
    explanation,
    immediateAction,
    serviceType: parsed.data.needed_service_type,
    canContinue: parsed.data.urgency !== "critical",
    findings,
  };
}

export function jsonFromModel(text: string): unknown {
  const fenced = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(fenced);
  } catch {
    return null;
  }
}

export function storedExplanation(report: AcousticReport): string {
  if (report.explanation.includes("Olası kaynaklar")) {
    return calm(report.explanation, 4000);
  }
  return calm(`${report.explanation} ${probabilitySentence(report.findings)}`, 4000);
}

export function resultCards(report: AcousticReport): ResultCard[] {
  return [
    { id: "urgency", title: "Aciliyet", body: safetyCopy(report.urgency) },
    { id: "meaning", title: "Ne anlama geldiği", body: report.explanation },
    { id: "action", title: "Hemen ne yapılması gerektiği", body: report.immediateAction },
  ];
}

const insertSchema = z.object({
  user_id: z.string().uuid(),
  car_id: z.string().uuid(),
  booking_id: z.string().uuid(),
  media_kind: z.literal("audio"),
  media_url: z.string().regex(/^audio:\/\/(m4a|wav|webm)\/[0-9a-f]{8}\/\d+$/),
  light_name: z.string().trim().min(1).max(120),
  urgency: z.enum(["low", "medium", "critical"]),
  explanation: z.string().trim().min(1).max(4000),
  immediate_action: z.string().trim().min(1).max(500),
  needed_service_type: z.enum(["gas_station", "tire_shop", "mechanic", "tow_truck"]),
});

export function diagnosticInsert(input: { userId: string; vehicle: VehicleFacts; report: AcousticReport; clip: AudioPayload }) {
  const parsed = insertSchema.safeParse({
    user_id: input.userId,
    car_id: input.vehicle.carId,
    booking_id: input.vehicle.bookingId,
    media_kind: "audio",
    media_url: mediaUrlFor(input.clip.base64, input.clip.byteLength, input.clip.mimeType),
    light_name: input.report.soundName,
    urgency: input.report.urgency,
    explanation: storedExplanation(input.report),
    immediate_action: input.report.immediateAction,
    needed_service_type: input.report.serviceType,
  });
  return parsed.success ? parsed.data : null;
}
