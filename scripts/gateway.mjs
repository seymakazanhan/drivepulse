import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { register } from "node:module";

import { allowedOrigin } from "./cors-origins.mjs";
import { jwtSecret } from "./jwt-secret.mjs";
import { assertFreshSession, handleAuth, readJwt } from "./local-auth.mjs";
import { RATE_LIMIT_MESSAGE, takeRateLimit } from "./local-rate.mjs";
import { guardAdminRest } from "./local-rbac.mjs";
import { containsCardField, handleAccountOtp, handleIdentityDocument } from "./local-security.mjs";
import {
  AUTH_ERROR,
  completeCheckout,
  failureRedirect,
  initializeCheckout,
  parseCallbackToken,
} from "./iyzico-payments.mjs";

process.env.JWT_SECRET = jwtSecret;

register("./ts-resolve-hook.mjs", import.meta.url);

const upstreamPort = Number(process.env.DRIVEPULSE_UPSTREAM_PORT ?? 54323);
const listenPort = Number(process.env.DRIVEPULSE_GATEWAY_PORT ?? 54321);
const BODY_LIMIT = 2_500_000;

const vision = await import("../src/features/vision/errors.ts");
const audio = await import("../src/features/audio/errors.ts");
const places = await import("../src/features/places/errors.ts");
const { handleDiagnoseHttp } = await import("../src/features/vision/engine.ts");
const { handleDiagnoseHttp: handleSoundHttp } = await import("../src/features/audio/engine.ts");
const { handleNearbyHttp } = await import("../src/features/places/engine.ts");
const kpsErrors = await import("../src/features/kps/errors.ts");
const { handleKpsHttp } = await import("../src/features/kps/engine.ts");
const { readKpsMode } = await import("../src/features/kps/service.ts");
const { default: pg } = await import("pg");
const { dbConfig } = await import("./db-config.mjs");
const { applyKpsResult } = await import("./local-kps.mjs");

function readDotEnv(name) {
  const fromProcess = process.env[name]?.trim();
  if (fromProcess) {
    return fromProcess;
  }
  const envPath = path.join(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) {
    return "";
  }
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match?.[1]?.trim() === name) {
      return match[2]?.trim() ?? "";
    }
  }
  return "";
}

function withCors(req, headers) {
  const next = {
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer",
    "cache-control": "no-store",
    ...headers,
  };
  const origin = allowedOrigin(typeof req.headers.origin === "string" ? req.headers.origin : "");
  if (!origin) {
    return next;
  }
  if (!next["access-control-allow-origin"]) {
    next["access-control-allow-origin"] = origin;
    next["vary"] = "Origin";
  }
  next["access-control-allow-methods"] = "GET, POST, PATCH, DELETE, OPTIONS";
  next["access-control-allow-headers"] = "apikey, authorization, content-type, prefer, accept-profile, content-profile, range, x-client-info, x-supabase-api-version, x-upsert";
  next["access-control-expose-headers"] = "content-range, content-location, location, prefer";
  return next;
}

function sendJson(req, res, status, body, extraHeaders = {}) {
  if (res.writableEnded) {
    return;
  }
  res.writeHead(status, withCors(req, { "content-type": "application/json; charset=utf-8", ...extraHeaders }));
  res.end(JSON.stringify(body));
}

function rejectRateLimit(req, res, retryAfter) {
  sendJson(req, res, 429, { message: RATE_LIMIT_MESSAGE, msg: RATE_LIMIT_MESSAGE }, { "retry-after": String(retryAfter ?? 60) });
}

function authRateScope(target, url) {
  if (target === "/auth/v1/signup") {
    return { scope: "register", limit: 8, windowMs: 15 * 60 * 1000 };
  }
  if (target === "/auth/v1/recover") {
    return { scope: "recover", limit: 8, windowMs: 15 * 60 * 1000 };
  }
  if (target === "/auth/v1/token" && url.includes("grant_type=password")) {
    return { scope: "login", limit: 20, windowMs: 15 * 60 * 1000 };
  }
  if (target === "/auth/v1/token" && url.includes("grant_type=refresh_token")) {
    return { scope: "refresh", limit: 30, windowMs: 15 * 60 * 1000 };
  }
  if (target === "/auth/v1/mfa/verify" || target === "/auth/v1/verify") {
    return { scope: "otp-verify", limit: 12, windowMs: 15 * 60 * 1000 };
  }
  return null;
}

async function liveUser(token) {
  const payload = readJwt(token);
  if (!payload || !(await assertFreshSession(payload))) {
    return null;
  }
  return payload;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on("data", (chunk) => {
      if (failed) {
        return;
      }
      size += chunk.length;
      if (size > BODY_LIMIT) {
        failed = true;
        reject(Object.assign(new Error("large"), { code: "LARGE" }));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (failed) {
        return;
      }
      const text = Buffer.concat(chunks).toString("utf8");
      if (!text) {
        resolve(null);
        return;
      }
      try {
        resolve(JSON.parse(text));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

async function handleDiagnose(req, res) {
  if (req.method !== "POST") {
    sendJson(req, res, 405, { error: vision.VISION_FAILED });
    return;
  }
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!(await liveUser(token))) {
    sendJson(req, res, 401, { error: vision.VISION_AUTH });
    return;
  }
  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    sendJson(req, res, 400, { error: error?.code === "LARGE" ? vision.VISION_IMAGE : vision.VISION_IMAGE });
    return;
  }
  const controller = new AbortController();
  const stop = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on("close", stop);
  try {
    const result = await handleDiagnoseHttp({
      method: "POST",
      authorization,
      body,
      apiKey: readDotEnv("GEMINI_API_KEY"),
      supabaseUrl: `http://127.0.0.1:${upstreamPort}`,
      anonKey: readDotEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
      signal: controller.signal,
    });
    sendJson(req, res, result.status, result.body);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return;
    }
    console.warn("diagnose-light failed");
    sendJson(req, res, 502, { error: vision.VISION_FAILED });
  }
}

async function handleSound(req, res) {
  if (req.method !== "POST") {
    sendJson(req, res, 405, { error: audio.AUDIO_FAILED });
    return;
  }
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!(await liveUser(token))) {
    sendJson(req, res, 401, { error: audio.AUDIO_AUTH });
    return;
  }
  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    sendJson(req, res, 400, { error: error?.code === "LARGE" ? audio.AUDIO_LARGE : audio.AUDIO_CLIP });
    return;
  }
  const controller = new AbortController();
  const stop = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on("close", stop);
  try {
    const result = await handleSoundHttp({
      method: "POST",
      authorization,
      body,
      apiKey: readDotEnv("GEMINI_API_KEY"),
      supabaseUrl: `http://127.0.0.1:${upstreamPort}`,
      anonKey: readDotEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
      signal: controller.signal,
    });
    sendJson(req, res, result.status, result.body);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return;
    }
    console.warn("diagnose-sound failed");
    sendJson(req, res, 502, { error: audio.AUDIO_FAILED });
  }
}

async function handleKps(req, res) {
  if (req.method !== "POST") {
    sendJson(req, res, 405, { error: kpsErrors.KPS_FAILED });
    return;
  }
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!(await liveUser(token))) {
    sendJson(req, res, 401, { error: kpsErrors.KPS_AUTH });
    return;
  }
  let body;
  try {
    body = await readJson(req);
  } catch {
    sendJson(req, res, 400, { error: kpsErrors.KPS_FAILED });
    return;
  }
  const controller = new AbortController();
  const stop = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on("close", stop);
  try {
    const result = await handleKpsHttp({
      method: "POST",
      authorization,
      body,
      env: {
        mode: readKpsMode(readDotEnv("KPS_MODE"), { allowMock: true }),
        endpoint: readDotEnv("KPS_ENDPOINT"),
        username: readDotEnv("KPS_USERNAME"),
        password: readDotEnv("KPS_PASSWORD"),
      },
      supabaseUrl: `http://127.0.0.1:${listenPort}`,
      anonKey: readDotEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
      applyResult: applyKpsResult,
      signal: controller.signal,
    });
    sendJson(req, res, result.status, result.body);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return;
    }
    console.warn("verify-license failed");
    sendJson(req, res, 502, { error: kpsErrors.KPS_FAILED });
  }
}

async function handleAccountOtpRoute(req, res) {
  if (req.method !== "POST") {
    sendJson(req, res, 405, { error: "Doğrulama kodu şu an gönderilemedi. Biraz sonra yeniden dene." });
    return;
  }
  let body;
  try {
    body = await readJson(req);
  } catch {
    sendJson(req, res, 400, { error: "Doğrulama kodu şu an gönderilemedi. Biraz sonra yeniden dene." });
    return;
  }
  const result = await handleAccountOtp(req, body ?? {});
  sendJson(req, res, result.status, result.body);
}

async function handleIdentityRoute(req, res) {
  if (req.method !== "POST") {
    sendJson(req, res, 405, { error: "Belge şu an okunamadı. Biraz sonra yeniden dene." });
    return;
  }
  let body;
  try {
    body = await readJson(req);
  } catch {
    sendJson(req, res, 400, { error: "Bu fotoğraf okunamadı. Belgeyi net çekip yeniden dene." });
    return;
  }
  const result = await handleIdentityDocument(req, body ?? {});
  sendJson(req, res, result.status, result.body);
}

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on("data", (chunk) => {
      if (failed) {
        return;
      }
      size += chunk.length;
      if (size > BODY_LIMIT) {
        failed = true;
        reject(Object.assign(new Error("large"), { code: "LARGE" }));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!failed) {
        resolve(Buffer.concat(chunks));
      }
    });
    req.on("error", reject);
  });
}

function redirectHtml(url) {
  const safe = String(url).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${safe}"><title>DrivePulse</title></head><body><p>Ödeme sonucu açılıyor.</p><script>location.replace(${JSON.stringify(url)});</script></body></html>`;
}

async function handleIyzicoInitialize(req, res) {
  if (req.method !== "POST") {
    sendJson(req, res, 405, { error: "Ödeme formu şu an açılamadı. Bağlantını kontrol edip yeniden dene." });
    return;
  }
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  const payload = await liveUser(token);
  if (!payload?.sub) {
    sendJson(req, res, 401, { error: AUTH_ERROR });
    return;
  }
  const taken = await takeRateLimit(req, "iyzico-init", 12, 15 * 60 * 1000);
  if (!taken.ok) {
    rejectRateLimit(req, res, taken.retryAfter);
    return;
  }
  let body;
  try {
    body = await readJson(req);
  } catch {
    sendJson(req, res, 400, { error: "Ödeme formu şu an açılamadı. Bağlantını kontrol edip yeniden dene." });
    return;
  }
  const bookingId = body?.rezervasyon_id ?? body?.booking_id;
  const result = await initializeCheckout({ userId: payload.sub, bookingId, req });
  sendJson(req, res, result.status, result.body);
}

async function handleIyzicoCallback(req, res) {
  if (req.method !== "POST") {
    res.writeHead(405, withCors(req, { "content-type": "text/plain; charset=utf-8" }));
    res.end("Yalnızca ödeme dönüşü kabul edilir.");
    return;
  }
  let raw;
  try {
    raw = await readRaw(req);
  } catch {
    res.writeHead(303, { location: failureRedirect(), "content-type": "text/html; charset=utf-8" });
    res.end(redirectHtml(failureRedirect()));
    return;
  }
  const token = parseCallbackToken(raw, req.headers["content-type"]);
  const result = await completeCheckout(token);
  res.writeHead(303, { location: result.redirect, "content-type": "text/html; charset=utf-8" });
  res.end(redirectHtml(result.redirect));
}

async function handleNearby(req, res) {
  if (req.method !== "POST") {
    sendJson(req, res, 405, { error: places.PLACES_FAILED });
    return;
  }
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!(await liveUser(token))) {
    sendJson(req, res, 401, { error: places.PLACES_AUTH });
    return;
  }
  let body;
  try {
    body = await readJson(req);
  } catch {
    sendJson(req, res, 400, { error: places.PLACES_QUERY });
    return;
  }
  const controller = new AbortController();
  const stop = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on("close", stop);
  try {
    const result = await handleNearbyHttp({
      method: "POST",
      authorization,
      body,
      apiKey: readDotEnv("GOOGLE_MAPS_API_KEY"),
      signal: controller.signal,
    });
    sendJson(req, res, result.status, result.body);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return;
    }
    console.warn("nearby-places failed");
    sendJson(req, res, 502, { error: places.PLACES_FAILED });
  }
}

const server = http.createServer(async (req, res) => {
  const url = req.url ?? "/";
  const target = url.split("?")[0];
  if (req.method === "OPTIONS" && (target.startsWith("/auth/v1") || target.startsWith("/rest/v1") || target.startsWith("/functions/v1") || target.startsWith("/api/payments/"))) {
    res.writeHead(204, withCors(req, { "access-control-max-age": "600" }));
    res.end();
    return;
  }
  if (target === "/functions/v1/diagnose-light") {
    if (req.method === "POST") {
      const taken = await takeRateLimit(req, "diagnose-light", 20, 15 * 60 * 1000);
      if (!taken.ok) {
        rejectRateLimit(req, res, taken.retryAfter);
        return;
      }
    }
    handleDiagnose(req, res).catch((error) => {
      console.warn("diagnose-light route failed");
      sendJson(req, res, 502, { error: vision.VISION_FAILED });
    });
    return;
  }
  if (target === "/functions/v1/diagnose-sound") {
    if (req.method === "POST") {
      const taken = await takeRateLimit(req, "diagnose-sound", 20, 15 * 60 * 1000);
      if (!taken.ok) {
        rejectRateLimit(req, res, taken.retryAfter);
        return;
      }
    }
    handleSound(req, res).catch((error) => {
      console.warn("diagnose-sound route failed");
      sendJson(req, res, 502, { error: audio.AUDIO_FAILED });
    });
    return;
  }
  if (target === "/functions/v1/verify-license") {
    if (req.method === "POST") {
      const taken = await takeRateLimit(req, "verify-license", 8, 15 * 60 * 1000);
      if (!taken.ok) {
        rejectRateLimit(req, res, taken.retryAfter);
        return;
      }
    }
    handleKps(req, res).catch(() => {
      console.warn("verify-license route failed");
      sendJson(req, res, 502, { error: kpsErrors.KPS_FAILED });
    });
    return;
  }
  if (target === "/functions/v1/nearby-places") {
    if (req.method === "POST") {
      const taken = await takeRateLimit(req, "nearby-places", 30, 15 * 60 * 1000);
      if (!taken.ok) {
        rejectRateLimit(req, res, taken.retryAfter);
        return;
      }
    }
    handleNearby(req, res).catch((error) => {
      console.warn("nearby-places route failed");
      sendJson(req, res, 502, { error: places.PLACES_FAILED });
    });
    return;
  }
  if (target === "/functions/v1/account-otp") {
    if (req.method === "POST") {
      const taken = await takeRateLimit(req, "account-otp", 12, 15 * 60 * 1000);
      if (!taken.ok) {
        rejectRateLimit(req, res, taken.retryAfter);
        return;
      }
    }
    handleAccountOtpRoute(req, res).catch(() => {
      console.warn("account-otp route failed");
      sendJson(req, res, 502, { error: "Doğrulama kodu şu an gönderilemedi. Biraz sonra yeniden dene." });
    });
    return;
  }
  if (target === "/api/payments/iyzico/initialize") {
    handleIyzicoInitialize(req, res).catch(() => {
      console.warn("iyzico initialize route failed");
      sendJson(req, res, 502, { error: "Ödeme formu şu an açılamadı. Bağlantını kontrol edip yeniden dene." });
    });
    return;
  }
  if (target === "/api/payments/iyzico/callback") {
    if (req.method === "POST") {
      const taken = await takeRateLimit(req, "iyzico-callback", 30, 15 * 60 * 1000);
      if (!taken.ok) {
        rejectRateLimit(req, res, taken.retryAfter);
        return;
      }
    }
    handleIyzicoCallback(req, res).catch(() => {
      console.warn("iyzico callback route failed");
      if (!res.headersSent) {
        res.writeHead(303, { location: failureRedirect(), "content-type": "text/html; charset=utf-8" });
      }
      res.end(redirectHtml(failureRedirect()));
    });
    return;
  }
  if (target === "/functions/v1/identity-document") {
    if (req.method === "POST") {
      const taken = await takeRateLimit(req, "identity-document", 30, 15 * 60 * 1000);
      if (!taken.ok) {
        rejectRateLimit(req, res, taken.retryAfter);
        return;
      }
    }
    handleIdentityRoute(req, res).catch(() => {
      console.warn("identity-document route failed");
      sendJson(req, res, 502, { error: "Belge şu an okunamadı. Biraz sonra yeniden dene." });
    });
    return;
  }
  if (url.startsWith("/auth/v1")) {
    const limited = authRateScope(target, url);
    if (limited && req.method === "POST") {
      const taken = await takeRateLimit(req, limited.scope, limited.limit, limited.windowMs);
      if (!taken.ok) {
        rejectRateLimit(req, res, taken.retryAfter);
        return;
      }
    }
    handleAuth(req, res, (headers) => withCors(req, headers)).catch((error) => {
      console.error(error);
      if (!res.headersSent) {
        res.writeHead(500, withCors(req, { "content-type": "application/json; charset=utf-8" }));
      }
      res.end(JSON.stringify({ msg: "Hesap işlemi şu an tamamlanamadı. Biraz sonra yeniden dene." }));
    });
    return;
  }
  if (!url.startsWith("/rest/v1")) {
    res.writeHead(404, withCors(req, { "content-type": "application/json; charset=utf-8" }));
    res.end(JSON.stringify({ message: "Yerel kapı yalnızca /rest/v1 yolunu iletir." }));
    return;
  }

  const resource = url.slice("/rest/v1".length) || "/";
  const table = resource.split("?")[0].replace(/^\//, "").split("/")[0];
  const restAuth = typeof req.headers.authorization === "string" ? req.headers.authorization.replace(/^Bearer\s+/i, "") : "";
  if (readJwt(restAuth) && !(await liveUser(restAuth))) {
    sendJson(req, res, 401, { message: "Oturumun süresi doldu. Yeniden giriş yap." });
    return;
  }
  if (req.method === "GET" && table === "cars") {
    const taken = await takeRateLimit(req, "search", 120, 60 * 1000);
    if (!taken.ok) {
      rejectRateLimit(req, res, taken.retryAfter);
      return;
    }
  }
  const forward = (payload) => {
    const headers = { ...req.headers, host: `127.0.0.1:${upstreamPort}` };
    if (payload) {
      headers["content-length"] = String(payload.length);
    }
    const proxyReq = http.request(
      {
        hostname: "127.0.0.1",
        port: upstreamPort,
        path: resource,
        method: req.method,
        headers,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode ?? 502, withCors(req, proxyRes.headers));
        proxyRes.pipe(res);
      },
    );

    proxyReq.on("error", () => {
      if (!res.headersSent) {
        res.writeHead(502, { "content-type": "application/json; charset=utf-8" });
      }
      res.end(JSON.stringify({ message: "Yerel veritabanı API şu an yanıt vermiyor." }));
    });

    if (payload) {
      proxyReq.end(payload);
    } else {
      req.pipe(proxyReq);
    }
  };

  const inspectWrite = req.method === "POST" || req.method === "PATCH" || req.method === "PUT" || req.method === "DELETE";
  if (inspectWrite) {
    readRaw(req)
      .then(async (payload) => {
        const text = payload.toString("utf8").trim();
        let parsed = null;
        if (text) {
          try {
            parsed = JSON.parse(text);
            if (containsCardField(parsed)) {
              sendJson(req, res, 400, { message: "Kart bilgisi kayda alınmaz. Ödeme adımı simülasyondur." });
              return;
            }
          } catch {
            // JSON değilse üst API kendi hatasını döndürür.
          }
        }
        const denied = await guardAdminRest(req, resource, parsed);
        if (denied) {
          sendJson(req, res, denied.status, denied.body);
          return;
        }
        forward(payload);
      })
      .catch(() => {
        sendJson(req, res, 413, { message: "Gönderilen veri çok büyük. Daha küçük bir dosya dene." });
      });
    return;
  }

  guardAdminRest(req, resource, null)
    .then((denied) => {
      if (denied) {
        sendJson(req, res, denied.status, denied.body);
        return;
      }
      forward(null);
    })
    .catch(() => {
      sendJson(req, res, 502, { message: "Yetki şu an kontrol edilemedi. Biraz sonra yeniden dene." });
    });
});

const expirePool = new pg.Pool(dbConfig());
setInterval(() => {
  expirePool.query("select public.expire_unpaid_bookings()").catch(() => {});
}, 60_000);

server.listen(listenPort, "127.0.0.1", () => {
  console.log(`gateway listening on 127.0.0.1:${listenPort}`);
});
