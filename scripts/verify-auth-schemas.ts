import { loginSchema, normalizePhone, registerSchema } from "../src/features/auth/schemas.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

assert(normalizePhone("+90 532 111 22 33") === "5321112233", "Ülke kodlu telefon sadeleşmedi.");
assert(normalizePhone("0532 111 22 33") === "5321112233", "Başında sıfır olan telefon sadeleşmedi.");
assert(normalizePhone("5321112233") === "5321112233", "Sade telefon değişti.");

const badEmail = loginSchema.safeParse({ email: "ali", password: "Surus2026" });
assert(!badEmail.success, "Geçersiz e-posta kabul edildi.");

const emptyPassword = loginSchema.safeParse({ email: "deniz@drivepulse.test", password: "" });
assert(!emptyPassword.success, "Boş şifre kabul edildi.");

const weakPassword = registerSchema.safeParse({
  fullName: "Deniz Aksoy",
  email: "deniz@drivepulse.test",
  phone: "5321112233",
  password: "kisa",
  legalAccepted: true,
  marketingAccepted: false,
});
assert(!weakPassword.success, "Zayıf şifre kabul edildi.");

const badPhone = registerSchema.safeParse({
  fullName: "Deniz Aksoy",
  email: "deniz@drivepulse.test",
  phone: "12345",
  password: "Surus2026",
  legalAccepted: true,
  marketingAccepted: false,
});
assert(!badPhone.success, "Kısa telefon kabul edildi.");

const missingConsent = registerSchema.safeParse({
  fullName: "Deniz Aksoy",
  email: "deniz@drivepulse.test",
  phone: "0532 111 22 33",
  password: "Surus2026",
  legalAccepted: false,
  marketingAccepted: true,
});
assert(!missingConsent.success, "Zorunlu yasal onay olmadan kayıt kabul edildi.");

const valid = registerSchema.safeParse({
  fullName: "  Deniz Aksoy ",
  email: "  deniz@drivepulse.test ",
  phone: "0532 111 22 33",
  password: "Surus2026",
  legalAccepted: true,
  marketingAccepted: false,
});
assert(valid.success, "Geçerli kayıt formu reddedildi.");
if (valid.success) {
  assert(valid.data.fullName === "Deniz Aksoy", "Ad soyad kırpılmadı.");
  assert(valid.data.email === "deniz@drivepulse.test", "E-posta kırpılmadı.");
  assert(valid.data.phone === "5321112233", "Telefon normalize edilmedi.");
  assert(valid.data.legalAccepted === true && valid.data.marketingAccepted === false, "Onay kutuları kayıt şemasına geçmedi.");
}

console.log("PASS zod şemaları");
