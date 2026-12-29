import type { ProfileRole } from "../../services/database.types";

export function isSuperAdminRole(role: string | null | undefined): boolean {
  return role === "admin" || role === "super_admin";
}

export function isStaffRole(role: string | null | undefined): boolean {
  return role === "staff" || isSuperAdminRole(role);
}

export function parseProfileRole(value: unknown): ProfileRole {
  if (value === "staff" || value === "admin" || value === "super_admin" || value === "user") {
    return value;
  }
  return "user";
}

export function roleLabel(role: ProfileRole): string {
  if (role === "staff") {
    return "Personel";
  }
  if (isSuperAdminRole(role)) {
    return "Süper yönetici";
  }
  return "Kullanıcı";
}
