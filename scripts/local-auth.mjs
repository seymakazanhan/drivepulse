import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import bcrypt from "bcryptjs";
import pg from "pg";

import { dbConfig } from "./db-config.mjs";
import { jwtSecret } from "./jwt-secret.mjs";
import { hashOtp, hashRefreshToken, otpMatches } from "./otp-hash.mjs";
import { writeOtpInbox } from "./otp-inbox.mjs";

const { Pool } = pg;
const scryptAsync = promisify(crypto.scrypt);

const ACCESS_TTL_SECONDS = 60 * 60;

let pool;

function getPool() {
  if (!pool) {
    pool = new Pool(dbConfig());
  }
  return pool;
}

function send(res, cors, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(
    status,
    cors({
      "content-type": "application/json; charset=utf-8",
      "content-length": Buffer.byteLength(payload),
    }),
  );
  res.end(payload);
}

function sendEmpty(res, cors, status) {
  res.writeHead(status, cors({}));
  res.end();
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 16_384) {
        reject(Object.assign(new Error("İstek çok büyük."), { status: 413, code: "payload_too_large" }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("İstek okunamadı."), { status: 400, code: "bad_json" }));
      }
    });
    req.on("error", reject);
  });
}

function authError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

export function normalizePhone(input) {
  const digits = String(input ?? "").replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length === 12) {
    return digits.slice(2);
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return digits.slice(1);
  }
  return digits;
}

function assertEmail(email) {
  const value = String(email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) || value.length > 254) {
    throw authError(422, "validation_failed", "E-posta formatı geçersiz. Örnek: ad@ornek.com");
  }
  return value;
}

function assertPassword(password) {
  const value = String(password ?? "");
  if (value.length < 8 || value.length > 72 || !/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/\d/.test(value)) {
    throw authError(
      422,
      "weak_password",
      "Şifre en az 8 karakter olmalı ve büyük harf, küçük harf ile rakam içermeli.",
    );
  }
  return value;
}

function assertProfile(data) {
  const fullName = String(data?.full_name ?? "").trim();
  const phone = normalizePhone(data?.phone);
  if (fullName.length < 2 || fullName.length > 120) {
    throw authError(422, "validation_failed", "Ad soyad en az 2, en fazla 120 karakter olmalı.");
  }
  if (!/^5\d{9}$/.test(phone)) {
    throw authError(422, "validation_failed", "Telefon 5 ile başlayan 10 haneli bir numara olmalı.");
  }
  return { full_name: fullName, phone };
}

async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

async function verifyPassword(password, stored) {
  const value = String(stored ?? "");
  if (value.startsWith("$2a$") || value.startsWith("$2b$") || value.startsWith("$2y$")) {
    return bcrypt.compare(password, value);
  }
  const [scheme, salt, hash] = value.split(":");
  if (scheme !== "scrypt" || !salt || !hash) {
    await bcrypt.hash(password, 4);
    return false;
  }
  const actual = await scryptAsync(password, salt, 32);
  const expected = Buffer.from(hash, "hex");
  if (actual.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(actual, expected);
}

function deviceLabel(req) {
  const agent = String(req?.headers?.["user-agent"] ?? "").slice(0, 180);
  if (/iphone|ipad|ios/i.test(agent)) {
    return "iPhone veya iPad";
  }
  if (/android/i.test(agent)) {
    return "Android cihaz";
  }
  if (/windows/i.test(agent)) {
    return "Windows tarayıcı";
  }
  if (/mac os|macintosh/i.test(agent)) {
    return "Mac tarayıcı";
  }
  return agent ? "Tarayıcı oturumu" : "Bu cihaz";
}

async function createChallenge(client, { userId, email, purpose, channel }) {
  await client.query(
    `update public.otp_challenges
     set consumed_at = now()
     where user_id = $1 and purpose = $2 and consumed_at is null`,
    [userId, purpose],
  );
  const code = String(crypto.randomInt(100000, 1000000));
  const inserted = await client.query(
    `insert into public.otp_challenges (user_id, email, purpose, channel, code_hash, expires_at)
     values ($1, $2, $3, $4, $5, now() + interval '5 minutes')
     returning id, expires_at`,
    [userId, email, purpose, channel, hashOtp(code)],
  );
  writeOtpInbox({
    challengeId: inserted.rows[0].id,
    email,
    purpose,
    code,
  });
  return {
    challenge_id: inserted.rows[0].id,
    purpose,
    channel,
    expires_at: inserted.rows[0].expires_at,
    mock: true,
    message: "Doğrulama kodu üretildi. Yerel geliştirmede kod bu bilgisayardaki .local/otp-inbox.json dosyasına yazılır.",
  };
}

function signJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const data = `${header}.${body}`;
  const signature = crypto.createHmac("sha256", jwtSecret).update(data).digest("base64url");
  return `${data}.${signature}`;
}

export function readJwt(token) {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3) {
    return null;
  }
  const [header, body, signature] = parts;
  const data = `${header}.${body}`;
  const expected = crypto.createHmac("sha256", jwtSecret).update(data).digest("base64url");
  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload?.sub || payload.role !== "authenticated") {
      return null;
    }
    if (payload.aud !== "authenticated" || payload.iss !== "drivepulse-local") {
      return null;
    }
    if (typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now()) {
      return null;
    }
    if (typeof payload.iat !== "number") {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function bearer(req) {
  const header = req.headers.authorization ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match?.[1] ?? "";
}

function userPayload(row) {
  const createdAt = new Date(row.created_at ?? Date.now()).toISOString();
  const meta = row.raw_user_meta_data ?? {};
  return {
    id: row.id,
    aud: "authenticated",
    role: "authenticated",
    email: row.email,
    email_confirmed_at: createdAt,
    phone: "",
    confirmed_at: createdAt,
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: meta,
    identities: [
      {
        identity_id: row.id,
        id: row.id,
        user_id: row.id,
        identity_data: { email: row.email, sub: row.id },
        provider: "email",
        last_sign_in_at: createdAt,
        created_at: createdAt,
        updated_at: createdAt,
      },
    ],
    created_at: createdAt,
    updated_at: createdAt,
    is_anonymous: false,
  };
}

async function issueSession(client, row, req, extra = {}) {
  const refreshToken = crypto.randomBytes(32).toString("base64url");
  const inserted = await client.query(
    `insert into auth.refresh_tokens (token, user_id, expires_at, device_label, user_agent, last_seen_at)
     values ($1, $2, now() + make_interval(days => 30), $3, $4, now())
     returning id`,
    [hashRefreshToken(refreshToken), row.id, deviceLabel(req), String(req?.headers?.["user-agent"] ?? "").slice(0, 240)],
  );
  const now = Math.floor(Date.now() / 1000);
  const ttl = Array.isArray(extra.amr) && extra.amr.includes("recovery") ? 10 * 60 : ACCESS_TTL_SECONDS;
  const accessToken = signJwt({
    role: "authenticated",
    sub: row.id,
    email: row.email,
    aud: "authenticated",
    iss: "drivepulse-local",
    iat: now,
    exp: now + ttl,
    sid: inserted.rows[0]?.id,
    ...extra,
  });
  return {
    access_token: accessToken,
    token_type: "bearer",
    expires_in: ttl,
    expires_at: now + ttl,
    refresh_token: refreshToken,
    user: userPayload(row),
  };
}

async function invalidateUserSessions(client, userId) {
  await client.query(`update auth.refresh_tokens set revoked = true where user_id = $1 and revoked = false`, [userId]);
  await client.query(`update auth.users set sessions_invalid_before = now() where id = $1`, [userId]);
}

export async function assertFreshSession(payload) {
  if (!payload?.sub) {
    return false;
  }
  try {
    const found = await getPool().query(`select sessions_invalid_before from auth.users where id = $1`, [payload.sub]);
    const invalidBefore = found.rows[0]?.sessions_invalid_before;
    if (invalidBefore && (payload.iat ?? 0) * 1000 < new Date(invalidBefore).getTime()) {
      return false;
    }
    if (typeof payload.sid === "string" && payload.sid) {
      const session = await getPool().query(
        `select 1 from auth.refresh_tokens
         where id = $1 and user_id = $2 and revoked = false and expires_at > now()`,
        [payload.sid, payload.sub],
      );
      return Boolean(session.rows[0]);
    }
    return true;
  } catch {
    return false;
  }
}

async function signup(body, req) {
  const email = assertEmail(body.email);
  const password = assertPassword(body.password);
  const profile = assertProfile(body.data);
  const passwordHash = await hashPassword(password);
  const id = crypto.randomUUID();
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const inserted = await client.query(
      `insert into auth.users (id, email, encrypted_password, raw_user_meta_data)
       values ($1, $2, $3, $4::jsonb)
       returning id, email, raw_user_meta_data, created_at`,
      [id, email, passwordHash, JSON.stringify(profile)],
    );
    await client.query("commit");
    return userPayload(inserted.rows[0]);
  } catch (error) {
    await client.query("rollback");
    if (error.code === "23505") {
      throw authError(422, "signup_failed", "Kayıt tamamlanamadı. Bilgileri kontrol edip yeniden dene.");
    }
    throw error;
  } finally {
    client.release();
  }
}

async function passwordGrant(body) {
  const email = assertEmail(body.email);
  const password = String(body.password ?? "");
  if (!password) {
    throw authError(400, "invalid_credentials", "E-posta veya şifre eşleşmedi. Bilgileri kontrol edip yeniden dene.");
  }
  const client = await getPool().connect();
  try {
    const found = await client.query(
      `select id, email, encrypted_password, raw_user_meta_data, created_at
       from auth.users
       where lower(email) = $1`,
      [email],
    );
    const row = found.rows[0];
    const matches = await verifyPassword(password, row?.encrypted_password);
    if (!row || !matches) {
      throw authError(400, "invalid_credentials", "E-posta veya şifre eşleşmedi. Bilgileri kontrol edip yeniden dene.");
    }
    if (!String(row.encrypted_password ?? "").startsWith("$2")) {
      const nextHash = await hashPassword(password);
      await client.query(`update auth.users set encrypted_password = $2, updated_at = now() where id = $1`, [row.id, nextHash]);
    }
    await client.query("begin");
    const challenge = await createChallenge(client, {
      userId: row.id,
      email: row.email,
      purpose: "login",
      channel: "email",
    });
    await client.query("commit");
    return challenge;
  } catch (error) {
    try {
      await client.query("rollback");
    } catch {
      // Oturum başlamadan fırlayan hatalarda rollback gerekmez.
    }
    throw error;
  } finally {
    client.release();
  }
}

async function verifyLoginOtp(body, req) {
  const challengeId = String(body.challenge_id ?? "");
  const code = String(body.code ?? "").trim();
  if (!challengeId || !/^\d{6}$/.test(code)) {
    throw authError(403, "otp_expired", "Doğrulama kodu geçersiz. Yeni bir kod iste.");
  }
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const found = await client.query(
      `select c.id, c.user_id, c.attempts, c.code_hash, u.email, u.raw_user_meta_data, u.created_at
       from public.otp_challenges c
       join auth.users u on u.id = c.user_id
       where c.id = $1 and c.purpose = 'login' and c.consumed_at is null and c.expires_at > now()`,
      [challengeId],
    );
    const row = found.rows[0];
    if (!row) {
      throw authError(403, "otp_expired", "Doğrulama kodu geçersiz veya süresi dolmuş. Yeni bir kod iste.");
    }
    if (row.attempts >= 5) {
      throw authError(429, "otp_locked", "Çok fazla hatalı kod denendi. Yeni bir kod iste.");
    }
    if (!otpMatches(row.code_hash, code)) {
      await client.query(`update public.otp_challenges set attempts = attempts + 1 where id = $1`, [row.id]);
      await client.query("commit");
      throw authError(403, "otp_expired", "Doğrulama kodu eşleşmedi. Kodu kontrol edip yeniden dene.");
    }
    await client.query(`update public.otp_challenges set consumed_at = now() where id = $1`, [row.id]);
    const session = await issueSession(
      client,
      { id: row.user_id, email: row.email, raw_user_meta_data: row.raw_user_meta_data, created_at: row.created_at },
      req,
    );
    await client.query("commit");
    return session;
  } catch (error) {
    try {
      await client.query("rollback");
    } catch {
      // Kod hatasında işlem kapanmış olabilir.
    }
    throw error;
  } finally {
    client.release();
  }
}

async function refreshGrant(body, req) {
  const refreshToken = String(body.refresh_token ?? "");
  if (!refreshToken) {
    throw authError(400, "session_not_found", "Oturumun süresi doldu. Yeniden giriş yap.");
  }
  const tokenHash = hashRefreshToken(refreshToken);
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const found = await client.query(
      `select t.token, u.id, u.email, u.raw_user_meta_data, u.created_at
       from auth.refresh_tokens t
       join auth.users u on u.id = t.user_id
       where t.token = $1 and t.revoked = false and t.expires_at > now()`,
      [tokenHash],
    );
    const row = found.rows[0];
    if (!row) {
      throw authError(400, "session_not_found", "Oturumun süresi doldu. Yeniden giriş yap.");
    }
    await client.query("update auth.refresh_tokens set revoked = true where token = $1", [tokenHash]);
    const session = await issueSession(client, row, req);
    await client.query(
      `update auth.refresh_tokens set last_seen_at = now() where token = $1`,
      [hashRefreshToken(session.refresh_token)],
    );
    await client.query("commit");
    return session;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function logout(req) {
  const payload = readJwt(bearer(req));
  if (!payload) {
    return;
  }
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await invalidateUserSessions(client, payload.sub);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function ensureRecoveryTable() {
  await getPool().query(`
    create table if not exists auth.recovery_tokens (
      email text primary key,
      token_hash text not null,
      expires_at timestamptz not null,
      attempts integer not null default 0
    )
  `);
  await getPool().query(`alter table auth.recovery_tokens add column if not exists attempts integer not null default 0`);
}

async function recover(body) {
  const email = assertEmail(body.email);
  await ensureRecoveryTable();
  const found = await getPool().query(`select id from auth.users where lower(email) = $1`, [email]);
  if (!found.rows[0]) {
    return {};
  }
  const token = String(crypto.randomInt(10000000, 100000000));
  const tokenHash = hashOtp(token);
  await getPool().query(
    `insert into auth.recovery_tokens (email, token_hash, expires_at, attempts)
     values ($1, $2, now() + interval '30 minutes', 0)
     on conflict (email) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at, attempts = 0`,
    [email, tokenHash],
  );
  writeOtpInbox({
    challengeId: `recovery:${email}`,
    email,
    purpose: "recovery",
    code: token,
  });
  return {};
}

async function verifyRecovery(body, req) {
  const email = assertEmail(body.email);
  const token = String(body.token ?? "").trim();
  if (body.type !== "recovery" || !/^\d{8}$/.test(token)) {
    throw authError(403, "otp_expired", "Yenileme kodu geçersiz veya süresi dolmuş. Yeni bir kod iste.");
  }
  await ensureRecoveryTable();
  const tokenHash = hashOtp(token);
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const found = await client.query(
      `select t.attempts, t.token_hash, u.id, u.email, u.raw_user_meta_data, u.created_at
       from auth.recovery_tokens t
       join auth.users u on lower(u.email) = t.email
       where t.email = $1 and t.expires_at > now()`,
      [email],
    );
    const row = found.rows[0];
    if (!row) {
      throw authError(403, "otp_expired", "Yenileme kodu geçersiz veya süresi dolmuş. Yeni bir kod iste.");
    }
    if (row.attempts >= 5) {
      throw authError(429, "otp_locked", "Çok fazla hatalı kod denendi. Yeni bir kod iste.");
    }
    if (!otpMatches(row.token_hash, token)) {
      await client.query(`update auth.recovery_tokens set attempts = attempts + 1 where email = $1`, [email]);
      await client.query("commit");
      throw authError(403, "otp_expired", "Yenileme kodu geçersiz veya süresi dolmuş. Yeni bir kod iste.");
    }
    await client.query(`delete from auth.recovery_tokens where email = $1`, [email]);
    await invalidateUserSessions(client, row.id);
    const session = await issueSession(client, row, req, { amr: ["recovery"] });
    await client.query("commit");
    return session;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function updateUser(req, body) {
  const payload = readJwt(bearer(req));
  if (!payload || !(await assertFreshSession(payload))) {
    throw authError(401, "session_not_found", "Oturumun süresi doldu. Yeniden giriş yap.");
  }
  const client = await getPool().connect();
  try {
    await client.query("begin");
    if (typeof body.password === "string" && body.password.length > 0) {
      const recovery = Array.isArray(payload.amr) && payload.amr.includes("recovery");
      if (!recovery) {
        const current = String(body.current_password ?? "");
        const stored = await client.query(`select encrypted_password from auth.users where id = $1`, [payload.sub]);
        const matches = await verifyPassword(current, stored.rows[0]?.encrypted_password);
        if (!matches) {
          throw authError(401, "reauthentication_needed", "Şifreyi değiştirmek için mevcut şifreni yaz.");
        }
      }
      const password = assertPassword(body.password);
      const passwordHash = await hashPassword(password);
      await client.query(`update auth.users set encrypted_password = $2, updated_at = now() where id = $1`, [
        payload.sub,
        passwordHash,
      ]);
      await invalidateUserSessions(client, payload.sub);
    }
    if (body.data && typeof body.data === "object") {
      const patch = {};
      if (body.data.full_name != null) {
        const fullName = String(body.data.full_name).trim();
        if (fullName.length < 2 || fullName.length > 120) {
          throw authError(422, "validation_failed", "Ad soyad en az 2, en fazla 120 karakter olmalı.");
        }
        patch.full_name = fullName;
      }
      if (body.data.phone != null) {
        const phone = normalizePhone(body.data.phone);
        if (!/^5\d{9}$/.test(phone)) {
          throw authError(422, "validation_failed", "Telefon 5 ile başlayan 10 haneli bir numara olmalı.");
        }
        patch.phone = phone;
      }
      if (Object.keys(patch).length > 0) {
        await client.query(
          `update auth.users
           set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || $2::jsonb,
               updated_at = now()
           where id = $1`,
          [payload.sub, JSON.stringify(patch)],
        );
      }
    }
    const found = await client.query(
      `select id, email, raw_user_meta_data, created_at from auth.users where id = $1`,
      [payload.sub],
    );
    await client.query("commit");
    if (!found.rows[0]) {
      throw authError(401, "session_not_found", "Oturumun süresi doldu. Yeniden giriş yap.");
    }
    return userPayload(found.rows[0]);
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function currentUser(req) {
  const payload = readJwt(bearer(req));
  if (!payload || !(await assertFreshSession(payload))) {
    throw authError(401, "session_not_found", "Oturumun süresi doldu. Yeniden giriş yap.");
  }
  const found = await getPool().query(
    `select id, email, raw_user_meta_data, created_at
     from auth.users
     where id = $1`,
    [payload.sub],
  );
  if (!found.rows[0]) {
    throw authError(401, "session_not_found", "Oturumun süresi doldu. Yeniden giriş yap.");
  }
  return userPayload(found.rows[0]);
}

export async function handleAuth(req, res, cors) {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  try {
    if (url.pathname === "/auth/v1/signup" && req.method === "POST") {
      send(res, cors, 200, await signup(await readBody(req), req));
      return;
    }
    if (url.pathname === "/auth/v1/token" && req.method === "POST") {
      const body = await readBody(req);
      const grant = url.searchParams.get("grant_type");
      if (grant === "password") {
        send(res, cors, 200, await passwordGrant(body));
        return;
      }
      if (grant === "refresh_token") {
        send(res, cors, 200, await refreshGrant(body, req));
        return;
      }
      throw authError(400, "validation_failed", "Bu giriş yöntemi desteklenmiyor.");
    }
    if (url.pathname === "/auth/v1/logout" && req.method === "POST") {
      await logout(req);
      sendEmpty(res, cors, 204);
      return;
    }
    if (url.pathname === "/auth/v1/user" && req.method === "GET") {
      send(res, cors, 200, await currentUser(req));
      return;
    }
    if (url.pathname === "/auth/v1/user" && req.method === "PUT") {
      send(res, cors, 200, await updateUser(req, await readBody(req)));
      return;
    }
    if (url.pathname === "/auth/v1/recover" && req.method === "POST") {
      send(res, cors, 200, await recover(await readBody(req)));
      return;
    }
    if (url.pathname === "/auth/v1/verify" && req.method === "POST") {
      send(res, cors, 200, await verifyRecovery(await readBody(req), req));
      return;
    }
    if (url.pathname === "/auth/v1/mfa/verify" && req.method === "POST") {
      send(res, cors, 200, await verifyLoginOtp(await readBody(req), req));
      return;
    }
    send(res, cors, 404, {
      error: "not_found",
      error_code: "not_found",
      msg: "İstenen kimlik yolu yok.",
    });
  } catch (error) {
    const status = error.status ?? 500;
    const code = error.code ?? "unexpected_failure";
    const message =
      status === 500
        ? "Hesap işlemi şu an tamamlanamadı. Biraz sonra yeniden dene."
        : error.message;
    if (status === 500) {
      console.error(error);
    }
    send(res, cors, status, {
      error: code,
      error_code: code,
      code,
      msg: message,
      weak_password:
        code === "weak_password"
          ? { reasons: ["length", "characters"], message }
          : undefined,
    });
  }
}
