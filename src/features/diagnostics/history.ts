import { z } from "zod";

import type { DiagnosticMediaKind, DiagnosticUrgency, ServiceType } from "../../services/database.types";
import type { UrgencyLevel } from "../../components/ui/UrgencyBadge";

const diagnosticRow = z.object({
  id: z.string().uuid(),
  car_id: z.string().uuid().nullable(),
  media_kind: z.enum(["image", "audio"]),
  light_name: z.string().nullable(),
  urgency: z.enum(["low", "medium", "critical"]),
  explanation: z.string().trim().min(1).max(4000),
  immediate_action: z.string().nullable(),
  needed_service_type: z.enum(["gas_station", "tire_shop", "mechanic", "tow_truck"]).nullable(),
  created_at: z.string().min(1),
});

const carRow = z.object({
  id: z.string().uuid(),
  brand: z.string().trim().min(1).max(40),
  model: z.string().trim().min(1).max(40),
  recommended_tire_pressure_psi: z.coerce.number().finite().gte(28).lte(50).optional(),
});

export type DiagnosticItem = {
  id: string;
  createdAt: Date;
  mediaKind: DiagnosticMediaKind;
  lightName: string | null;
  urgency: DiagnosticUrgency;
  explanation: string;
  immediateAction: string | null;
  serviceType: ServiceType | null;
  brand: string | null;
  model: string | null;
  psi: number | null;
};

export function urgencyLevel(urgency: DiagnosticUrgency): UrgencyLevel {
  if (urgency === "low") {
    return "safe";
  }
  if (urgency === "medium") {
    return "caution";
  }
  return "stop";
}

export function mediaLabel(kind: DiagnosticMediaKind): string {
  return kind === "image" ? "Fotoğraflı teşhis" : "Ses kaydıyla teşhis";
}

export function serviceLabel(type: ServiceType): string {
  switch (type) {
    case "gas_station":
      return "Akaryakıt";
    case "tire_shop":
      return "Lastikçi";
    case "mechanic":
      return "Servis";
    case "tow_truck":
      return "Çekici";
  }
}

export function assembleDiagnostics(rows: unknown, cars: unknown): DiagnosticItem[] | null {
  const parsedRows = z.array(diagnosticRow).safeParse(rows);
  const parsedCars = z.array(carRow).safeParse(cars);
  if (!parsedRows.success || !parsedCars.success) {
    return null;
  }
  const byId = new Map(parsedCars.data.map((car) => [car.id, car]));
  const items: DiagnosticItem[] = [];
  for (const row of parsedRows.data) {
    const createdAt = new Date(row.created_at);
    if (Number.isNaN(createdAt.getTime())) {
      return null;
    }
    const car = row.car_id ? byId.get(row.car_id) : undefined;
    items.push({
      id: row.id,
      createdAt,
      mediaKind: row.media_kind,
      lightName: row.light_name?.trim() || null,
      urgency: row.urgency,
      explanation: row.explanation.trim(),
      immediateAction: row.immediate_action?.trim() || null,
      serviceType: row.needed_service_type,
      brand: car?.brand ?? null,
      model: car?.model ?? null,
      psi: car?.recommended_tire_pressure_psi ?? null,
    });
  }
  items.sort((left, right) => {
    const delta = right.createdAt.getTime() - left.createdAt.getTime();
    if (delta !== 0) {
      return delta;
    }
    if (left.id === right.id) {
      return 0;
    }
    return left.id < right.id ? 1 : -1;
  });
  return items;
}
