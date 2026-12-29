import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const PLACEHOLDER = "drivepulse-local-jwt-secret-not-for-production";
const secretPath = path.join(process.cwd(), ".local", "jwt-secret");

function loadSecret() {
  fs.mkdirSync(path.dirname(secretPath), { recursive: true });
  if (fs.existsSync(secretPath)) {
    const current = fs.readFileSync(secretPath, "utf8").trim();
    if (current && current !== PLACEHOLDER && current.length >= 32) {
      try {
        fs.chmodSync(secretPath, 0o600);
      } catch {
        // Windows ACL her zaman chmod ile değişmez.
      }
      return current;
    }
  }
  const next = crypto.randomBytes(48).toString("base64url");
  fs.writeFileSync(secretPath, `${next}\n`, { encoding: "utf8" });
  try {
    fs.chmodSync(secretPath, 0o600);
  } catch {
    // Windows ACL her zaman chmod ile değişmez.
  }
  return next;
}

export const jwtSecret = loadSecret();
