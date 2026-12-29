import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { jwtSecret } from "./jwt-secret.mjs";

const inboxPath = path.join(process.cwd(), ".local", "otp-inbox.json");

function inboxKey() {
  return crypto.createHash("sha256").update(`otp-inbox:${jwtSecret}`).digest();
}

function seal(code) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", inboxKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(code), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

function open(value) {
  if (typeof value !== "string" || value.length < 24) {
    return null;
  }
  try {
    const raw = Buffer.from(value, "base64");
    if (raw.length < 29) {
      return null;
    }
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", inboxKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return /^\d{6}$/.test(value) ? value : null;
  }
}

function readInbox() {
  if (!fs.existsSync(inboxPath)) {
    return { codes: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(inboxPath, "utf8"));
    return parsed && typeof parsed === "object" && parsed.codes && typeof parsed.codes === "object"
      ? parsed
      : { codes: {} };
  } catch {
    return { codes: {} };
  }
}

export function writeOtpInbox({ challengeId, email, purpose, code }) {
  const inbox = readInbox();
  inbox.codes[String(challengeId)] = {
    email: email ?? null,
    purpose,
    code: seal(code),
    written_at: new Date().toISOString(),
  };
  const cutoff = Date.now() - 15 * 60 * 1000;
  for (const [key, row] of Object.entries(inbox.codes)) {
    const written = Date.parse(row?.written_at ?? "");
    if (!Number.isFinite(written) || written < cutoff) {
      delete inbox.codes[key];
    }
  }
  fs.mkdirSync(path.dirname(inboxPath), { recursive: true });
  fs.writeFileSync(inboxPath, `${JSON.stringify(inbox, null, 2)}\n`, "utf8");
  try {
    fs.chmodSync(inboxPath, 0o600);
  } catch {
    // Windows ACL her zaman chmod ile değişmez.
  }
}

export function readOtpCode(challengeId) {
  const inbox = readInbox();
  const row = inbox.codes[String(challengeId)];
  return row ? open(row.code) : null;
}
