import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import pg from "pg";

import { dbConfig } from "./db-config.mjs";
import { assertFreshSession, readJwt } from "./local-auth.mjs";
import { hashOtp, otpMatches } from "./otp-hash.mjs";
import { writeOtpInbox } from "./otp-inbox.mjs";

const { Pool } = pg;

let pool;

function getPool() {
  if (!pool) {
    pool = new Pool(dbConfig());
  }
  return pool;
}

function bearer(req) {
  const header = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  return header.replace(/^Bearer\s+/i, "");
}

async function actorId(req) {
  const payload = readJwt(bearer(req));
  if (!payload?.sub || !(await assertFreshSession(payload))) {
    return null;
  }
  return payload.sub;
}

function fail(status, error) {
  return { status, body: { error } };
}

const OTP_START = "Doğrulama kodu şu an gönderilemedi. Biraz sonra yeniden dene.";
const OTP_BAD = "Doğrulama kodu geçersiz veya süresi dolmuş. Yeni bir kod iste.";
const OTP_AUTH = "Oturumun kapandı. Giriş yapıp yeniden dene.";
const IDENTITY_AUTH = "Oturumun kapandı. Giriş yapıp belgeyi yeniden dene.";
const IDENTITY_DENIED = "Bu belgeyi yalnızca hesap sahibi ve yönetici görebilir.";
const IDENTITY_INVALID = "Bu fotoğraf okunamadı. Belgeyi net çekip yeniden dene.";
const IDENTITY_MISSING = "Bu belge henüz yüklenmedi.";

function jpegOk(base64, byteLength) {
  if (typeof base64 !== "string" || !base64.startsWith("/9j/") || base64.length < 32 || base64.length > 2_100_000) {
    return false;
  }
  return Number.isInteger(byteLength) && byteLength >= 32 && byteLength <= 1_500_000;
}

export async function handleAccountOtp(req, body) {
  const userId = await actorId(req);
  if (!userId) {
    return fail(401, OTP_AUTH);
  }
  const action = String(body?.action ?? "");
  const purpose = String(body?.purpose ?? "");
  const channel = body?.channel === "sms" ? "sms" : "email";
  if (purpose !== "checkout" && purpose !== "delete_account") {
    return fail(400, OTP_START);
  }

  const client = await getPool().connect();
  try {
    if (action === "start") {
      const recent = await client.query(
        `select count(*)::int as total
         from public.otp_challenges
         where user_id = $1 and purpose = $2 and created_at > now() - interval '15 minutes'`,
        [userId, purpose],
      );
      if ((recent.rows[0]?.total ?? 0) >= 5) {
        return fail(429, "Çok fazla kod istendi. 15 dakika sonra yeniden dene.");
      }
      await client.query(
        `update public.otp_challenges
         set consumed_at = now()
         where user_id = $1 and purpose = $2 and consumed_at is null`,
        [userId, purpose],
      );
      const emailRow = await client.query(`select email from auth.users where id = $1`, [userId]);
      const code = String(crypto.randomInt(100000, 1000000));
      const inserted = await client.query(
        `insert into public.otp_challenges (user_id, email, purpose, channel, code_hash, expires_at)
         values ($1, $2, $3, $4, $5, now() + interval '5 minutes')
         returning id`,
        [userId, emailRow.rows[0]?.email ?? null, purpose, channel, hashOtp(code)],
      );
      writeOtpInbox({
        challengeId: inserted.rows[0].id,
        email: emailRow.rows[0]?.email ?? null,
        purpose,
        code,
      });
      return {
        status: 200,
        body: {
          challenge_id: inserted.rows[0].id,
          purpose,
          channel,
          mock: true,
          message: "Doğrulama kodu üretildi. Yerel geliştirmede kod bu bilgisayardaki .local/otp-inbox.json dosyasına yazılır.",
        },
      };
    }

    if (action === "verify") {
      const challengeId = String(body?.challenge_id ?? "");
      const code = String(body?.code ?? "").trim();
      if (!challengeId || !/^\d{6}$/.test(code)) {
        return fail(403, OTP_BAD);
      }
      await client.query("begin");
      const found = await client.query(
        `select id, attempts, code_hash
         from public.otp_challenges
         where id = $1 and user_id = $2 and purpose = $3 and consumed_at is null and expires_at > now()`,
        [challengeId, userId, purpose],
      );
      const row = found.rows[0];
      if (!row) {
        await client.query("rollback");
        return fail(403, OTP_BAD);
      }
      if (row.attempts >= 5) {
        await client.query("rollback");
        return fail(429, "Çok fazla hatalı kod denendi. Yeni bir kod iste.");
      }
      if (!otpMatches(row.code_hash, code)) {
        await client.query(`update public.otp_challenges set attempts = attempts + 1 where id = $1`, [row.id]);
        await client.query("commit");
        return fail(403, "Doğrulama kodu eşleşmedi. Kodu kontrol edip yeniden dene.");
      }
      await client.query(`update public.otp_challenges set consumed_at = now() where id = $1`, [row.id]);
      const ticket = await client.query(
        `insert into public.otp_tickets (user_id, purpose, expires_at)
         values ($1, $2, now() + interval '10 minutes')
         returning id`,
        [userId, purpose],
      );
      await client.query("commit");
      return { status: 200, body: { ticket_id: ticket.rows[0].id, purpose } };
    }

    return fail(400, OTP_START);
  } catch {
    try {
      await client.query("rollback");
    } catch {
      // İşlem başlamadıysa rollback gerekmez.
    }
    return fail(502, OTP_START);
  } finally {
    client.release();
  }
}

export async function handleIdentityDocument(req, body) {
  const userId = await actorId(req);
  if (!userId) {
    return fail(401, IDENTITY_AUTH);
  }
  const action = String(body?.action ?? "read");
  const kind = String(body?.kind ?? "");
  const targetUser = String(body?.user_id ?? userId);
  if (kind && kind !== "license_front" && kind !== "license_back" && kind !== "id_photo") {
    return fail(400, IDENTITY_INVALID);
  }

  const client = await getPool().connect();
  try {
    const role = await client.query(`select role from public.profiles where id = $1`, [userId]);
    const actorRole = role.rows[0]?.role;
    const reviewer = actorRole === "admin" || actorRole === "super_admin";
    const staff = actorRole === "staff";
    if (targetUser !== userId && !reviewer && !staff) {
      return fail(403, IDENTITY_DENIED);
    }
    if (targetUser !== userId && staff) {
      const target = await client.query(`select license_status from public.profiles where id = $1`, [targetUser]);
      const status = target.rows[0]?.license_status;
      if (status !== "pending" && status !== "expired") {
        return fail(403, IDENTITY_DENIED);
      }
    }

    if (action === "status") {
      const listed = await client.query(
        `select kind, updated_at from public.identity_documents where user_id = $1`,
        [targetUser],
      );
      const documents = listed.rows.map((row) => ({ kind: row.kind, updated_at: row.updated_at }));
      if (!documents.some((row) => row.kind === "license_front")) {
        const legacy = await client.query(`select updated_at from public.license_documents where user_id = $1`, [targetUser]);
        if (legacy.rows[0]) {
          documents.push({ kind: "license_front", updated_at: legacy.rows[0].updated_at });
        }
      }
      return {
        status: 200,
        body: { documents },
      };
    }

    if (action === "write") {
      if (targetUser !== userId) {
        return fail(403, IDENTITY_DENIED);
      }
      const image = String(body?.image_base64 ?? "");
      const byteLength = Number(body?.byte_length);
      if (!jpegOk(image, byteLength)) {
        return fail(400, IDENTITY_INVALID);
      }
      await client.query(
        `insert into public.identity_documents (user_id, kind, mime_type, byte_length, image_base64)
         values ($1, $2, 'image/jpeg', $3, $4)
         on conflict (user_id, kind) do update
           set mime_type = excluded.mime_type,
               byte_length = excluded.byte_length,
               image_base64 = excluded.image_base64,
               updated_at = now()`,
        [userId, kind, byteLength, image],
      );
      return { status: 200, body: { kind, stored: true } };
    }

    const found = await client.query(
      `select kind, mime_type, image_base64
       from public.identity_documents
       where user_id = $1 and kind = $2`,
      [targetUser, kind],
    );
    if (!found.rows[0] && kind === "license_front") {
      const legacy = await client.query(
        `select 'license_front' as kind, mime_type, image_base64 from public.license_documents where user_id = $1`,
        [targetUser],
      );
      if (legacy.rows[0]) {
        found.rows[0] = legacy.rows[0];
      }
    }
    if (!found.rows[0]) {
      return fail(404, IDENTITY_MISSING);
    }
    return {
      status: 200,
      body: {
        kind: found.rows[0].kind,
        mime_type: found.rows[0].mime_type,
        image_base64: found.rows[0].image_base64,
      },
    };
  } catch {
    return fail(502, IDENTITY_INVALID);
  } finally {
    client.release();
  }
}

const CARD_KEYS = /^(card_?number|pan|cvv|cvc|card_?cvv|card_?expiry|cardexpiry)$/i;

export function containsCardField(value) {
  if (Array.isArray(value)) {
    return value.some((item) => containsCardField(item));
  }
  if (!value || typeof value !== "object") {
    return false;
  }
  for (const [key, nested] of Object.entries(value)) {
    if (CARD_KEYS.test(key)) {
      return true;
    }
    if (containsCardField(nested)) {
      return true;
    }
  }
  return false;
}
