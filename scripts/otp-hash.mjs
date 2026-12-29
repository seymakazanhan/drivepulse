import crypto from "node:crypto";

import { jwtSecret } from "./jwt-secret.mjs";

export function hashOtp(code) {
  return crypto.createHmac("sha256", jwtSecret).update(String(code)).digest("hex");
}

export function otpMatches(stored, code) {
  const actual = Buffer.from(String(stored ?? ""), "utf8");
  const expected = Buffer.from(hashOtp(code), "utf8");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function hashRefreshToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}
