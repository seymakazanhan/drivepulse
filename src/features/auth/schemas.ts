import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .min(1, "E-posta adresini yaz.")
  .max(254, "E-posta adresi çok uzun.")
  .email("E-posta formatı geçersiz. Örnek: ad@ornek.com");

export const passwordSchema = z
  .string()
  .min(8, "Şifre en az 8 karakter olmalı.")
  .max(72, "Şifre en fazla 72 karakter olabilir.")
  .regex(/[a-z]/, "Şifrede en az bir küçük harf olmalı.")
  .regex(/[A-Z]/, "Şifrede en az bir büyük harf olmalı.")
  .regex(/\d/, "Şifrede en az bir rakam olmalı.");

export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length === 12) {
    return digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Telefon numarasını yaz.")
  .transform(normalizePhone)
  .refine((value) => /^5\d{9}$/.test(value), "Telefon 5 ile başlayan 10 haneli bir numara olmalı.");

export const fullNameSchema = z
  .string()
  .trim()
  .min(2, "Ad soyad en az 2 karakter olmalı.")
  .max(120, "Ad soyad en fazla 120 karakter olabilir.");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Şifreni yaz.").max(72, "Şifre en fazla 72 karakter olabilir."),
});

export const registerSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  legalAccepted: z.literal(true, {
    errorMap: () => ({ message: "KVKK Aydınlatma Metni ve Üyelik Sözleşmesi onaylanmadan hesap açılmaz." }),
  }),
  marketingAccepted: z.boolean(),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegisterValues = z.infer<typeof registerSchema>;

export function fieldMessages(error: z.ZodError, keys: string[]): Record<string, string> {
  const flat = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  const messages: Record<string, string> = {};
  for (const key of keys) {
    const message = flat[key]?.[0];
    if (message) {
      messages[key] = message;
    }
  }
  return messages;
}
