import { z } from "zod";

export function parseDiagnosticId(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = z.string().uuid().safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function parseSupportCarId(value: string | string[] | undefined): string | null {
  return parseDiagnosticId(value);
}

export function parseSupportSource(value: string | string[] | undefined): "ai" | "rental" | "support" {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "ai" || raw === "rental" || raw === "support") {
    return raw;
  }
  return "support";
}
