import { z } from "zod";

import type { DiagnosticMediaKind, DiagnosticUrgency, ServiceType } from "../../services/database.types";
import { mediaLabel, serviceLabel, type DiagnosticItem } from "../diagnostics/history";

export const SUPPORT_BODY_MAX = 2000;

const urgencyText: Record<DiagnosticUrgency, string> = {
  low: "Güvenli",
  medium: "Dikkat",
  critical: "Hemen dur",
};

export type BriefInput = {
  lightName: string | null;
  urgency: DiagnosticUrgency;
  explanation: string;
  immediateAction: string | null;
  serviceType: ServiceType | null;
  brand: string | null;
  model: string | null;
  mediaKind: DiagnosticMediaKind;
  createdAt: Date;
};

const briefSchema = z.object({
  lightName: z.string().nullable(),
  urgency: z.enum(["low", "medium", "critical"]),
  explanation: z.string().trim().min(1).max(4000),
  immediateAction: z.string().nullable(),
  serviceType: z.enum(["gas_station", "tire_shop", "mechanic", "tow_truck"]).nullable(),
  brand: z.string().nullable(),
  model: z.string().nullable(),
  mediaKind: z.enum(["image", "audio"]),
  createdAt: z.date(),
});

function field(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

export function diagnosticBrief(item: BriefInput): string | null {
  const parsed = briefSchema.safeParse(item);
  if (!parsed.success || Number.isNaN(parsed.data.createdAt.getTime())) {
    return null;
  }
  const car =
    parsed.data.brand && parsed.data.model ? field(`${parsed.data.brand} ${parsed.data.model}`) : "Araç bilgisi yok";
  const when = new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(parsed.data.createdAt);
  const lines = [
    "DrivePulse teşhis raporu",
    `Zaman: ${when}`,
    `Araç: ${car}`,
    `Tür: ${mediaLabel(parsed.data.mediaKind)}`,
    `Başlık: ${field(parsed.data.lightName ?? "Uyarı kaydı")}`,
    `Aciliyet: ${urgencyText[parsed.data.urgency]}`,
    `Anlam: ${field(parsed.data.explanation)}`,
    `Hemen: ${field(parsed.data.immediateAction ?? "Ek adım yazılmadı.")}`,
  ];
  if (parsed.data.serviceType) {
    lines.push(`Önerilen yer: ${serviceLabel(parsed.data.serviceType)}`);
  }
  let text = lines.join("\n");
  if (text.length > SUPPORT_BODY_MAX) {
    text = `${text.slice(0, SUPPORT_BODY_MAX - 1)}…`;
  }
  return text.startsWith("DrivePulse teşhis raporu") ? text : null;
}

const rowSchema = z.object({
  user_id: z.string().uuid(),
  diagnostic_id: z.string().uuid(),
  body: z.string().min(24).max(SUPPORT_BODY_MAX),
});

export function supportRow(userId: string, item: DiagnosticItem): z.infer<typeof rowSchema> | null {
  const body = diagnosticBrief(item);
  if (!body?.startsWith("DrivePulse teşhis raporu")) {
    return null;
  }
  const parsed = rowSchema.safeParse({
    user_id: userId,
    diagnostic_id: item.id,
    body,
  });
  return parsed.success ? parsed.data : null;
}
