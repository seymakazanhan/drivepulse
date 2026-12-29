import { z } from "zod";

import type { LicenseStatus } from "../../services/database.types";

import { DRIVER_ERROR } from "./errors";

const driverRow = z.object({
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
  license_status: z.enum(["missing", "pending", "valid", "expired"]),
  license_expires_on: z.string().nullable().optional(),
});

export type DriverProfile = {
  fullName: string | null;
  phone: string | null;
  licenseStatus: LicenseStatus;
  licenseExpiresOn: string | null;
};

export function parseDriver(row: unknown): DriverProfile {
  const parsed = driverRow.safeParse(row);
  if (!parsed.success) {
    throw new Error(DRIVER_ERROR);
  }
  const fullName = parsed.data.full_name?.trim() || null;
  const phone = parsed.data.phone?.trim() || null;
  return {
    fullName,
    phone,
    licenseStatus: parsed.data.license_status,
    licenseExpiresOn: parsed.data.license_expires_on?.slice(0, 10) ?? null,
  };
}

export function licenseAllowsRental(driver: DriverProfile | null, todayIso: string): boolean {
  if (!driver || driver.licenseStatus !== "valid") {
    return false;
  }
  if (driver.licenseExpiresOn && driver.licenseExpiresOn < todayIso) {
    return false;
  }
  return true;
}
