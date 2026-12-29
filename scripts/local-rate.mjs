import crypto from "node:crypto";

import pg from "pg";

import { dbConfig } from "./db-config.mjs";

const { Pool } = pg;
let pool;

function getPool() {
  if (!pool) {
    pool = new Pool(dbConfig());
  }
  return pool;
}

function keyOf(req, scope) {
  const ip = String(req.socket?.remoteAddress ?? "local");
  const authorization = typeof req.headers?.authorization === "string" ? req.headers.authorization : "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  const actor = token ? crypto.createHash("sha256").update(token).digest("hex").slice(0, 16) : "anon";
  return `${scope}:${ip}:${actor}`;
}

export async function takeRateLimit(req, scope, limit, windowMs) {
  const key = keyOf(req, scope);
  try {
    const result = await getPool().query(
      `insert into public.rate_limit_buckets (bucket_key, hit_count, reset_at)
       values ($1, 1, now() + ($2::int * interval '1 millisecond'))
       on conflict (bucket_key) do update
         set hit_count = case
           when public.rate_limit_buckets.reset_at <= now() then 1
           else public.rate_limit_buckets.hit_count + 1
         end,
         reset_at = case
           when public.rate_limit_buckets.reset_at <= now() then now() + ($2::int * interval '1 millisecond')
           else public.rate_limit_buckets.reset_at
         end
       returning hit_count, reset_at`,
      [key, windowMs],
    );
    const count = Number(result.rows[0]?.hit_count ?? limit + 1);
    const resetAt = Date.parse(result.rows[0]?.reset_at ?? "") || Date.now() + windowMs;
    if (count > limit) {
      return { ok: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)) };
    }
    return { ok: true, remaining: Math.max(0, limit - count) };
  } catch {
    return { ok: false, remaining: 0, retryAfter: 60 };
  }
}

export const RATE_LIMIT_MESSAGE = "Çok fazla istek gönderildi. Biraz bekleyip yeniden dene.";
