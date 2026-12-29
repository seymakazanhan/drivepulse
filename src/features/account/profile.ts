import { z } from "zod";

import type { KpsVerificationStatus, LicenseStatus } from "../../services/database.types";
import { fullNameSchema, phoneSchema } from "../auth/schemas";
import { isValidTcKimlik, normalizeTcKimlik } from "../kps/tcKimlik";

const MONTH_LENGTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function localIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isLeapYear(year: number): boolean {
  return year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
}

export function parseLicenseDate(input: string): string | null {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(input.trim());
  if (!match) {
    return null;
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || year < 1990 || year > 2100) {
    return null;
  }
  const length = month === 2 && isLeapYear(year) ? 29 : MONTH_LENGTH[month - 1];
  if (!length || day < 1 || day > length) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function formatLicenseDateInput(input: string): string {
  const digits = input.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
}

export function formatLicenseDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match || !parseLicenseDate(`${match[3]}.${match[2]}.${match[1]}`)) {
    return "";
  }
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function normalizeLicenseSerial(input: string): string {
  return input.trim().replace(/\s+/g, "").toLocaleUpperCase("tr-TR");
}

export const licenseSerialSchema = z
  .string()
  .trim()
  .min(1, "Ehliyet belge numarasını yaz.")
  .transform(normalizeLicenseSerial)
  .refine((value) => /^[A-ZÇĞİÖŞÜ]{1,3}\d{6}$/.test(value), "Belge numarası harf ve 6 rakamdan oluşmalı. Örnek: AA123456");

export const tcKimlikSchema = z
  .string()
  .trim()
  .min(1, "T.C. kimlik numaranı yaz.")
  .transform(normalizeTcKimlik)
  .refine((value) => isValidTcKimlik(value), "T.C. kimlik numarası 11 haneli ve geçerli olmalı.");

function licenseDateSchema(todayIso: string) {
  return z
    .string()
    .trim()
    .min(1, "Ehliyet geçerlilik tarihini gün.ay.yıl olarak yaz.")
    .transform((value, ctx) => {
      const iso = parseLicenseDate(value);
      if (!iso) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Tarih geçersiz. Örnek: 15.08.2030" });
        return z.NEVER;
      }
      const year = Number(iso.slice(0, 4));
      const maxYear = Number(todayIso.slice(0, 4)) + 30;
      if (!Number.isFinite(maxYear) || year > maxYear) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Ehliyet tarihi en fazla 30 yıl ileride olabilir." });
        return z.NEVER;
      }
      return iso;
    });
}

export function createProfileSchema(todayIso: string) {
  return z.object({
    fullName: fullNameSchema,
    phone: phoneSchema,
    tcKimlikNo: tcKimlikSchema,
    licenseSerial: licenseSerialSchema,
    licenseExpiresOn: licenseDateSchema(todayIso),
    emergencyName: fullNameSchema,
    emergencyPhone: phoneSchema,
  });
}

export type ProfileInput = z.infer<ReturnType<typeof createProfileSchema>>;

export type ProfilePatch = {
  full_name: string;
  phone: string;
  tc_kimlik_no: string;
  license_serial: string;
  license_expires_on: string;
  license_status: "pending" | "expired";
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

export function licenseStatusFor(expiresOnIso: string, todayIso: string): "valid" | "expired" {
  return expiresOnIso < todayIso ? "expired" : "valid";
}

export function licenseStatusOnSave(expiresOnIso: string, todayIso: string): "pending" | "expired" {
  return expiresOnIso < todayIso ? "expired" : "pending";
}

export function profilePatch(values: ProfileInput, todayIso: string): ProfilePatch {
  return {
    full_name: values.fullName,
    phone: values.phone,
    tc_kimlik_no: values.tcKimlikNo,
    license_serial: values.licenseSerial,
    license_expires_on: values.licenseExpiresOn,
    license_status: licenseStatusOnSave(values.licenseExpiresOn, todayIso),
    emergency_contact_name: values.emergencyName,
    emergency_contact_phone: values.emergencyPhone,
  };
}

const profileRow = z.object({
  full_name: z.string().nullable(),
  phone: z.string().nullable(),
  license_status: z.enum(["missing", "pending", "valid", "expired"]),
  license_serial: z.string().nullable(),
  license_expires_on: z.string().nullable(),
  tc_kimlik_no: z.string().nullable().optional(),
  kps_verification_status: z.enum(["PENDING", "VERIFIED", "REJECTED", "ERROR"]).optional(),
  emergency_contact_name: z.string().nullable(),
  emergency_contact_phone: z.string().nullable(),
});

export type ProfileDetails = {
  fullName: string | null;
  phone: string | null;
  licenseStatus: LicenseStatus;
  licenseSerial: string | null;
  licenseExpiresOn: string | null;
  tcKimlikNo: string | null;
  kpsVerificationStatus: KpsVerificationStatus;
  licensePhotoPresent: boolean;
  emergencyName: string | null;
  emergencyPhone: string | null;
};

export function parseProfile(row: unknown): ProfileDetails | null {
  const parsed = profileRow.safeParse(row);
  if (!parsed.success) {
    return null;
  }
  const expires = parsed.data.license_expires_on;
  return {
    fullName: parsed.data.full_name?.trim() || null,
    phone: parsed.data.phone?.trim() || null,
    licenseStatus: parsed.data.license_status,
    licenseSerial: parsed.data.license_serial?.trim() || null,
    licenseExpiresOn: expires && /^\d{4}-\d{2}-\d{2}/.test(expires) ? expires.slice(0, 10) : null,
    tcKimlikNo: parsed.data.tc_kimlik_no?.trim() || null,
    kpsVerificationStatus: parsed.data.kps_verification_status ?? "PENDING",
    licensePhotoPresent: false,
    emergencyName: parsed.data.emergency_contact_name?.trim() || null,
    emergencyPhone: parsed.data.emergency_contact_phone?.trim() || null,
  };
}
