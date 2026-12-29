const BODY_LIMIT = 2_500_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

export const RATE_LIMIT_MESSAGE = "Çok fazla istek gönderildi. Biraz bekleyip yeniden dene.";

export function takeEdgeRateLimit(request: Request, scope: string, limit: number, windowMs: number) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || "edge";
  const authorization = request.headers.get("authorization") ?? "";
  const key = `${scope}:${ip}:${authorization.slice(-24)}`;
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, remaining: limit - 1, retryAfter: 0 };
  }
  if (current.count >= limit) {
    return { ok: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  current.count += 1;
  return { ok: true, remaining: limit - current.count, retryAfter: 0 };
}

export async function readJsonBody(request: Request): Promise<{ ok: true; body: unknown } | { ok: false }> {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > BODY_LIMIT) {
    return { ok: false };
  }
  const text = await request.text();
  if (text.length > BODY_LIMIT) {
    return { ok: false };
  }
  if (!text) {
    return { ok: true, body: null };
  }
  try {
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: true, body: null };
  }
}

export async function assertLiveSession(
  authorization: string | null,
  supabaseUrl: string,
  anonKey: string,
): Promise<boolean> {
  if (!authorization || !supabaseUrl || !anonKey) {
    return false;
  }
  const response = await fetch(`${supabaseUrl.replace(/\/$/, "")}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: authorization,
    },
  });
  return response.ok;
}
