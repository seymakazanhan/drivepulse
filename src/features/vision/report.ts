import { z } from "zod";

import type { DiagnosticUrgency, ServiceType } from "../../services/database.types";

import { psiToken, type VehicleFacts } from "./vehicle";

const rawReport = z.object({
  light_name: z.string().trim().min(1).max(200),
  urgency: z.enum(["low", "medium", "critical"]),
  explanation: z.string().trim().min(1).max(8000),
  immediate_action: z.string().trim().min(1).max(2000),
  needed_service_type: z.enum(["gas_station", "tire_shop", "mechanic", "tow_truck"]),
});

export type VisionReport = {
  lightName: string;
  urgency: DiagnosticUrgency;
  explanation: string;
  immediateAction: string;
  serviceType: ServiceType;
};

export type ResultCard = {
  id: "urgency" | "meaning" | "action";
  title: string;
  body: string;
};

function calm(value: string, max: number): string {
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

export function parseVisionReport(input: unknown): VisionReport | null {
  const parsed = rawReport.safeParse(input);
  if (!parsed.success) {
    return null;
  }
  const explanation = calm(parsed.data.explanation, 4000);
  const immediateAction = calm(parsed.data.immediate_action, 500);
  const lightName = calm(parsed.data.light_name, 120);
  if (!explanation || !immediateAction || !lightName) {
    return null;
  }
  return {
    lightName,
    urgency: parsed.data.urgency,
    explanation,
    immediateAction,
    serviceType: parsed.data.needed_service_type,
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

export function urgencyCopy(urgency: DiagnosticUrgency): string {
  switch (urgency) {
    case "low":
      return "Güvenli. Sürüşe devam edebilirsin; ilk uygun anda kontrol ettir.";
    case "medium":
      return "Dikkat. Bugün içinde bu uyarıyla ilgilen.";
    case "critical":
      return "Hemen dur. Aracı güvenli bir yere çek, sonra devam et.";
  }
}

export function withTirePressure(report: VisionReport, psi: number): VisionReport {
  const token = psiToken(psi);
  const blob = `${report.lightName} ${report.explanation} ${report.immediateAction}`.toLocaleLowerCase("tr-TR");
  const aboutTire = report.serviceType === "tire_shop" || blob.includes("lastik") || blob.includes("tpms");
  if (!aboutTire || blob.includes(token.toLocaleLowerCase("tr-TR"))) {
    return report;
  }
  const note = `Bu araç için doğru lastik basıncı ${token}.`;
  const room = Math.max(500 - note.length - 1, 0);
  const immediateAction = `${report.immediateAction.slice(0, room).trim()} ${note}`.trim();
  return { ...report, immediateAction };
}

export function resultCards(report: VisionReport): ResultCard[] {
  return [
    { id: "urgency", title: "Aciliyet", body: urgencyCopy(report.urgency) },
    { id: "meaning", title: "Ne anlama geldiği", body: report.explanation },
    { id: "action", title: "Hemen ne yapılması gerektiği", body: report.immediateAction },
  ];
}

const insertSchema = z.object({
  user_id: z.string().uuid(),
  car_id: z.string().uuid(),
  booking_id: z.string().uuid(),
  media_kind: z.literal("image"),
  media_url: z.string().regex(/^vision:\/\/jpeg\/[0-9a-f]{8}\/\d+$/),
  light_name: z.string().trim().min(1).max(120),
  urgency: z.enum(["low", "medium", "critical"]),
  explanation: z.string().trim().min(1).max(4000),
  immediate_action: z.string().trim().min(1).max(500),
  needed_service_type: z.enum(["gas_station", "tire_shop", "mechanic", "tow_truck"]),
});

export function diagnosticInsert(input: { userId: string; vehicle: VehicleFacts; report: VisionReport; mediaUrl: string }) {
  const parsed = insertSchema.safeParse({
    user_id: input.userId,
    car_id: input.vehicle.carId,
    booking_id: input.vehicle.bookingId,
    media_kind: "image",
    media_url: input.mediaUrl,
    light_name: input.report.lightName,
    urgency: input.report.urgency,
    explanation: input.report.explanation,
    immediate_action: input.report.immediateAction,
    needed_service_type: input.report.serviceType,
  });
  return parsed.success ? parsed.data : null;
}
