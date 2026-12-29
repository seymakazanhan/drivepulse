import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import pg from "pg";

import { dbConfig } from "./db-config.mjs";

const require = createRequire(import.meta.url);
const Iyzipay = require("iyzipay");
const { Pool } = pg;

const INIT_ERROR = "Ödeme formu şu an açılamadı. Bağlantını kontrol edip yeniden dene.";
const AUTH_ERROR = "Oturumun kapandı. Giriş yapıp ödemeyi yeniden dene.";
const BOOKING_ERROR = "Bu rezervasyon ödemeye açık değil. Tarih ekranından yeniden başla.";
const KEY_ERROR = "iyzico anahtarları henüz yok. .env dosyasına sandbox anahtarlarını ekle.";
const AMOUNT_ERROR = "Ödeme tutarı rezervasyonla eşleşmedi. Kartından çekim yapılmadıysa destekten yaz.";

let pool;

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

function getPool() {
  if (!pool) {
    pool = new Pool(dbConfig());
  }
  return pool;
}

export function readIyzicoConfig() {
  const apiKey = readDotEnv("IYZICO_API_KEY");
  const secretKey = readDotEnv("IYZICO_SECRET_KEY");
  const uri = readDotEnv("IYZICO_BASE_URL") || "https://sandbox-api.iyzipay.com";
  return { apiKey, secretKey, uri, ready: Boolean(apiKey && secretKey && uri) };
}

function createClient() {
  const config = readIyzicoConfig();
  if (!config.ready) {
    return null;
  }
  return new Iyzipay({
    apiKey: config.apiKey,
    secretKey: config.secretKey,
    uri: config.uri,
  });
}

function callbackBase() {
  return (readDotEnv("IYZICO_CALLBACK_BASE") || "http://127.0.0.1:54321").replace(/\/$/, "");
}

function webBase() {
  return (readDotEnv("EXPO_PUBLIC_WEB_URL") || "http://localhost:8081").replace(/\/$/, "");
}

export function moneyText(amount) {
  return Number(amount).toFixed(2);
}

export function amountsMatch(left, right) {
  const a = Math.round(Number(left) * 100);
  const b = Math.round(Number(right) * 100);
  return Number.isFinite(a) && Number.isFinite(b) && a === b && a > 0;
}

function splitName(fullName) {
  const parts = String(fullName ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return { name: "DrivePulse", surname: "Musteri" };
  }
  if (parts.length === 1) {
    return { name: parts[0], surname: parts[0] };
  }
  return { name: parts[0], surname: parts.slice(1).join(" ") };
}

function gsmNumber(phone) {
  const digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("90") && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.startsWith("0") && digits.length === 11) {
    return `+90${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith("5")) {
    return `+90${digits}`;
  }
  return "";
}

function clientIp(req) {
  const forwarded = typeof req.headers["x-forwarded-for"] === "string" ? req.headers["x-forwarded-for"].split(",")[0].trim() : "";
  const raw = forwarded || req.socket?.remoteAddress || "127.0.0.1";
  return raw.replace(/^::ffff:/, "") || "127.0.0.1";
}

function callIyzico(method, request) {
  return new Promise((resolve, reject) => {
    method(request, (error, result) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(result ?? {});
    });
  });
}

async function withPaymentWrite(work) {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    await client.query("select set_config('drivepulse.payment_apply', '1', true)");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

async function loadBooking(bookingId, userId) {
  const result = await getPool().query(
    `select b.id, b.user_id, b.car_id, b.total_amount, b.status, b.payment_status, b.pnr, b.iyzico_token, b.fulfillment,
            c.brand, c.model, p.full_name, p.phone, p.tc_kimlik_no, u.email
       from public.bookings b
       join public.cars c on c.id = b.car_id
       join public.profiles p on p.id = b.user_id
       join auth.users u on u.id = b.user_id
      where b.id = $1 and b.user_id = $2`,
    [bookingId, userId],
  );
  return result.rows[0] ?? null;
}

export async function initializeCheckout({ userId, bookingId, req }) {
  if (!userId) {
    return { status: 401, body: { error: AUTH_ERROR } };
  }
  if (!/^[0-9a-f-]{36}$/i.test(String(bookingId ?? ""))) {
    return { status: 400, body: { error: BOOKING_ERROR } };
  }
  const client = createClient();
  if (!client) {
    return { status: 503, body: { error: KEY_ERROR } };
  }

  const booking = await loadBooking(bookingId, userId);
  if (!booking || booking.status !== "active" || booking.payment_status === "paid") {
    return { status: 409, body: { error: BOOKING_ERROR } };
  }
  if (booking.payment_status !== "pending" && booking.payment_status !== "failed") {
    return { status: 409, body: { error: BOOKING_ERROR } };
  }

  const phone = gsmNumber(booking.phone);
  if (!phone) {
    return { status: 400, body: { error: "Ödeme için profilinde geçerli bir telefon numarası olmalı." } };
  }

  const config = readIyzicoConfig();
  const identity = String(booking.tc_kimlik_no ?? "").replace(/\D/g, "");
  const sandbox = config.uri.includes("sandbox");
  if (identity.length !== 11 && !sandbox) {
    return { status: 400, body: { error: "Ödeme için profilinde T.C. kimlik numarası olmalı." } };
  }

  const names = splitName(booking.full_name);
  const price = moneyText(booking.total_amount);
  const address = booking.fulfillment === "delivery" ? "Adrese teslim" : "Istanbul DrivePulse teslim noktasi";
  const request = {
    locale: Iyzipay.LOCALE.TR,
    conversationId: booking.id,
    price,
    paidPrice: price,
    currency: Iyzipay.CURRENCY.TRY,
    basketId: booking.id,
    paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
    callbackUrl: `${callbackBase()}/api/payments/iyzico/callback`,
    enabledInstallments: [1],
    buyer: {
      id: booking.user_id,
      name: names.name,
      surname: names.surname,
      gsmNumber: phone,
      email: booking.email,
      identityNumber: identity.length === 11 ? identity : "11111111111",
      registrationAddress: address,
      ip: clientIp(req),
      city: "Istanbul",
      country: "Turkey",
      zipCode: "34000",
    },
    billingAddress: {
      contactName: `${names.name} ${names.surname}`.trim(),
      city: "Istanbul",
      country: "Turkey",
      address,
      zipCode: "34000",
    },
    basketItems: [
      {
        id: booking.car_id,
        name: `${booking.brand} ${booking.model} kiralama`,
        category1: "Arac kiralama",
        itemType: Iyzipay.BASKET_ITEM_TYPE.PHYSICAL,
        price,
      },
    ],
  };

  let result;
  try {
    result = await callIyzico(client.checkoutFormInitialize.create.bind(client.checkoutFormInitialize), request);
  } catch {
    return { status: 502, body: { error: INIT_ERROR } };
  }

  if (result.status !== "success" || typeof result.checkoutFormContent !== "string" || typeof result.token !== "string") {
    return { status: 502, body: { error: INIT_ERROR } };
  }

  await withPaymentWrite((client) =>
    client.query(
      `update public.bookings
          set iyzico_token = $1, payment_status = 'pending', updated_at = now()
        where id = $2 and user_id = $3 and payment_status <> 'paid'`,
      [result.token, booking.id, userId],
    ),
  );

  return {
    status: 200,
    body: {
      checkoutFormContent: result.checkoutFormContent,
      token: result.token,
    },
  };
}

async function findByToken(token) {
  const result = await getPool().query(
    `select id, user_id, total_amount, status, payment_status, pnr, iyzico_token
       from public.bookings
      where iyzico_token = $1`,
    [token],
  );
  return result.rows[0] ?? null;
}

async function writeLog(booking, token, status, paymentId, amount) {
  await getPool().query(
    `insert into public.payment_logs (booking_id, user_id, token, payment_id, status, amount, conversation_id)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [booking.id, booking.user_id, token, paymentId, status, amount, booking.id],
  );
}

export function successRedirect(pnr) {
  return `${webBase()}/confirmation?pnr=${encodeURIComponent(pnr ?? "")}`;
}

export function failureRedirect() {
  return `${webBase()}/payment-failed`;
}

export async function completeCheckout(token) {
  const clean = String(token ?? "").trim();
  if (clean.length < 8 || clean.length > 200) {
    return { ok: false, redirect: failureRedirect() };
  }

  const booking = await findByToken(clean);
  if (!booking) {
    return { ok: false, redirect: failureRedirect() };
  }
  if (booking.payment_status === "paid" && booking.status === "active") {
    return { ok: true, redirect: successRedirect(booking.pnr) };
  }

  const client = createClient();
  if (!client) {
    return { ok: false, redirect: failureRedirect() };
  }

  let result;
  try {
    result = await callIyzico(client.checkoutForm.retrieve.bind(client.checkoutForm), {
      locale: Iyzipay.LOCALE.TR,
      conversationId: booking.id,
      token: clean,
    });
  } catch {
    return { ok: false, redirect: failureRedirect() };
  }

  const paidPrice = result.paidPrice ?? result.price;
  const success =
    result.status === "success" &&
    result.paymentStatus === "SUCCESS" &&
    String(result.currency ?? "TRY") === "TRY" &&
    amountsMatch(paidPrice, booking.total_amount) &&
    amountsMatch(result.price ?? paidPrice, booking.total_amount);

  if (!success) {
    await withPaymentWrite((client) =>
      client.query(
        `update public.bookings
            set payment_status = 'failed', status = 'cancelled', updated_at = now()
          where id = $1 and payment_status <> 'paid'`,
        [booking.id],
      ),
    );
    await writeLog(booking, clean, "failure", result.paymentId ?? null, Number(booking.total_amount));
    return { ok: false, redirect: failureRedirect(), message: AMOUNT_ERROR };
  }

  await withPaymentWrite((client) =>
    client.query(
      `update public.bookings
          set payment_status = 'paid', status = 'active', updated_at = now()
        where id = $1`,
      [booking.id],
    ),
  );
  await writeLog(booking, clean, "success", result.paymentId ?? null, Number(booking.total_amount));
  return { ok: true, redirect: successRedirect(booking.pnr) };
}

export function parseCallbackToken(raw, contentType) {
  const text = Buffer.isBuffer(raw) ? raw.toString("utf8") : String(raw ?? "");
  if (!text) {
    return "";
  }
  if (String(contentType ?? "").includes("application/json")) {
    try {
      const body = JSON.parse(text);
      return typeof body?.token === "string" ? body.token : "";
    } catch {
      return "";
    }
  }
  const params = new URLSearchParams(text);
  return params.get("token") ?? "";
}

export { INIT_ERROR, AUTH_ERROR, KEY_ERROR };
