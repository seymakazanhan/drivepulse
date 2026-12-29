import { z } from "zod";

import type { ServiceType } from "../../services/database.types";

const serviceSchema = z.enum(["gas_station", "tire_shop", "mechanic", "tow_truck"]);

export type GuideRequest = {
  serviceType: ServiceType;
  psi: number | null;
  brand: string | null;
  model: string | null;
  action: string | null;
  title: string | null;
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function calm(value: string | undefined, max: number): string | null {
  if (!value) {
    return null;
  }
  const text = value.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
}

function readPsi(value: string | undefined): number | null | "invalid" {
  if (!value || !value.trim()) {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 28 || parsed > 50) {
    return "invalid";
  }
  return Math.round(parsed * 10) / 10;
}

export function parseGuideRequest(input: {
  service?: string | string[];
  psi?: string | string[];
  brand?: string | string[];
  model?: string | string[];
  action?: string | string[];
  title?: string | string[];
}): GuideRequest | null {
  const service = serviceSchema.safeParse(first(input.service));
  if (!service.success) {
    return null;
  }
  const psi = readPsi(first(input.psi));
  if (psi === "invalid") {
    return null;
  }
  return {
    serviceType: service.data,
    psi,
    brand: calm(first(input.brand), 40),
    model: calm(first(input.model), 40),
    action: calm(first(input.action), 180),
    title: calm(first(input.title), 80),
  };
}

export function guideParams(request: GuideRequest): Record<string, string> {
  const params: Record<string, string> = { service: request.serviceType };
  if (request.psi != null) {
    params.psi = String(request.psi);
  }
  if (request.brand) {
    params.brand = request.brand;
  }
  if (request.model) {
    params.model = request.model;
  }
  if (request.action) {
    params.action = request.action;
  }
  if (request.title) {
    params.title = request.title;
  }
  return params;
}
