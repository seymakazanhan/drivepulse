import { adminBase, adminHref, isLegacyAdminPath } from "../admin/path";
import { parseCarId } from "../cars/ids";
import { isLegalSlug } from "../legal/documents";

const STATIC = new Set([
  "/booking",
  "/ai-mechanic",
  "/favorites",
  "/bookings",
  "/profile",
  "/security",
  "/identity",
  "/diagnostics",
  "/guide",
  "/support",
  "/assist",
  "/handover",
  "/checkout",
  "/confirmation",
  "/payment-failed",
  "/host",
  "/host/car-edit",
  "/host/bulk",
  "/legal",
  "/forgot-password",
  "/reset-password",
]);

function adminPaths(): Set<string> {
  return new Set([
    adminBase(),
    adminHref("cars"),
    adminHref("car-edit"),
    adminHref("licenses"),
    adminHref("support"),
    adminHref("users"),
    adminHref("bookings"),
    adminHref("listings"),
    adminHref("faq"),
    adminHref("audit"),
  ]);
}

export type RedirectExtra = {
  carId?: string | string[];
  pickup?: string | string[];
  dropoff?: string | string[];
  pnr?: string | string[];
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function safeNext(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("?") || raw.includes("#") || raw.includes("\\") || raw.includes("%")) {
    return "/";
  }
  if (isLegacyAdminPath(raw)) {
    return "/";
  }
  if (STATIC.has(raw) || adminPaths().has(raw)) {
    return raw;
  }
  if (raw === "/legal") {
    return "/legal";
  }
  if (raw.startsWith("/legal/")) {
    const slug = raw.slice("/legal/".length);
    return isLegalSlug(slug) ? `/legal/${slug}` : "/";
  }
  if (raw.startsWith("/car/")) {
    const carId = parseCarId(raw.slice("/car/".length));
    return carId ? `/car/${carId}` : "/";
  }
  return "/";
}

export function bookingCarId(value: string | string[] | undefined): string | null {
  return parseCarId(Array.isArray(value) ? value[0] : value);
}

function extraOf(value: string | string[] | RedirectExtra | undefined): RedirectExtra {
  if (value == null) {
    return {};
  }
  if (typeof value === "string" || Array.isArray(value)) {
    return { carId: value };
  }
  return value;
}

export function nextTarget(redirect: string | string[] | undefined, extra?: string | string[] | RedirectExtra) {
  const next = safeNext(redirect);
  const params = extraOf(extra);
  if (next === "/booking") {
    const id = bookingCarId(params.carId);
    return id ? { pathname: "/booking" as const, params: { carId: id } } : { pathname: "/booking" as const };
  }
  if (next === "/checkout") {
    const id = bookingCarId(params.carId);
    const pickup = first(params.pickup);
    const dropoff = first(params.dropoff);
    return id && pickup && dropoff
      ? { pathname: "/checkout" as const, params: { carId: id, pickup, dropoff } }
      : { pathname: "/booking" as const };
  }
  if (next === "/confirmation") {
    const pnr = first(params.pnr);
    return pnr ? { pathname: "/confirmation" as const, params: { pnr } } : { pathname: "/bookings" as const };
  }
  if (next === "/ai-mechanic") {
    return { pathname: "/ai-mechanic" as const };
  }
  if (next === "/favorites") {
    return { pathname: "/favorites" as const };
  }
  if (next === "/bookings") {
    return { pathname: "/bookings" as const };
  }
  if (next === "/profile") {
    return { pathname: "/profile" as const };
  }
  if (next === "/security") {
    return { pathname: "/security" as const };
  }
  if (next === "/identity") {
    return { pathname: "/identity" as const };
  }
  if (next === "/diagnostics") {
    return { pathname: "/diagnostics" as const };
  }
  if (next === "/guide") {
    return { pathname: "/guide" as const };
  }
  if (next === "/support") {
    return { pathname: "/support" as const };
  }
  if (next === "/assist") {
    return { pathname: "/assist" as const };
  }
  if (next === "/handover") {
    return { pathname: "/handover" as const };
  }
  if (next === adminBase() || next.startsWith(`${adminBase()}/`)) {
    return { pathname: next as "/" };
  }
  if (next === "/host" || next === "/host/car-edit" || next === "/host/bulk") {
    return { pathname: next as "/host" };
  }
  if (next === "/legal") {
    return { pathname: "/legal" as const };
  }
  if (next.startsWith("/legal/")) {
    return { pathname: "/legal/[slug]" as const, params: { slug: next.slice("/legal/".length) } };
  }
  if (next === "/forgot-password") {
    return { pathname: "/forgot-password" as const };
  }
  if (next === "/reset-password") {
    return { pathname: "/reset-password" as const };
  }
  if (next.startsWith("/car/")) {
    return { pathname: "/car/[id]" as const, params: { id: next.slice("/car/".length) } };
  }
  return { pathname: "/" as const };
}

export function loginParams(pathname: string, extra?: string | string[] | RedirectExtra) {
  const redirect = safeNext(pathname);
  const params = extraOf(extra);
  const id = redirect === "/booking" || redirect === "/checkout" ? bookingCarId(params.carId) : null;
  const pickup = redirect === "/checkout" ? first(params.pickup) : undefined;
  const dropoff = redirect === "/checkout" ? first(params.dropoff) : undefined;
  const pnr = redirect === "/confirmation" ? first(params.pnr) : undefined;
  return {
    redirect,
    ...(id ? { carId: id } : {}),
    ...(pickup ? { pickup } : {}),
    ...(dropoff ? { dropoff } : {}),
    ...(pnr ? { pnr } : {}),
  };
}
