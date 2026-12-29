export function adminSlug(): string {
  const raw = process.env.EXPO_PUBLIC_ADMIN_PATH?.trim() ?? "";
  return raw.replace(/^\/+|\/+$/g, "");
}

export function adminBase(): string {
  return `/${adminSlug()}`;
}

export function adminHref(suffix = ""): string {
  const clean = suffix.replace(/^\/+/, "");
  return clean ? `${adminBase()}/${clean}` : adminBase();
}

export function isAdminPanelSlug(value: string | string[] | undefined): boolean {
  const slug = Array.isArray(value) ? value[0] : value;
  return Boolean(slug) && slug === adminSlug();
}

export function isLegacyAdminPath(value: string): boolean {
  return value === "/admin" || value.startsWith("/admin/");
}
