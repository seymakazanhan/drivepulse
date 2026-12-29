type JwtClaims = {
  role: string | null;
  sub: string | null;
};

function readEnv(name: string): string {
  const deno = (globalThis as { Deno?: { env?: { get?: (name: string) => string | undefined } } }).Deno;
  const fromDeno = deno?.env?.get?.(name) || "";
  if (fromDeno.trim()) {
    return fromDeno.trim();
  }
  if (typeof process !== "undefined") {
    return (process.env[name] || "").trim();
  }
  return "";
}

function readJwtSecret(): string {
  return readEnv("JWT_SECRET") || readEnv("SUPABASE_JWT_SECRET");
}

function allowedIssuer(iss: string): boolean {
  if (iss === "drivepulse-local") {
    return true;
  }
  const supabaseUrl = readEnv("SUPABASE_URL").replace(/\/$/, "");
  return Boolean(supabaseUrl) && iss === `${supabaseUrl}/auth/v1`;
}

function padBase64(value: string): string {
  return value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
}

function decodeBase64Url(value: string): Uint8Array {
  const binary = atob(padBase64(value));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function encodeBase64Url(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hmacSha256(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return encodeBase64Url(signature);
}

export async function readVerifiedJwt(authorization: string | null): Promise<JwtClaims | null> {
  if (!authorization || !/^Bearer\s+\S+$/i.test(authorization.trim())) {
    return null;
  }
  const secret = readJwtSecret();
  if (secret.length < 16) {
    return null;
  }
  const token = authorization.trim().replace(/^Bearer\s+/i, "");
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    return null;
  }
  try {
    const header = JSON.parse(atob(padBase64(parts[0]))) as { alg?: unknown };
    if (header.alg !== "HS256") {
      return null;
    }
    const expected = await hmacSha256(secret, `${parts[0]}.${parts[1]}`);
    const actualBytes = decodeBase64Url(parts[2]);
    const expectedBytes = decodeBase64Url(expected);
    if (actualBytes.length !== expectedBytes.length) {
      return null;
    }
    let diff = 0;
    for (let index = 0; index < actualBytes.length; index += 1) {
      diff |= actualBytes[index] ^ expectedBytes[index];
    }
    if (diff !== 0) {
      return null;
    }
    const payload = JSON.parse(atob(padBase64(parts[1]))) as {
      role?: unknown;
      sub?: unknown;
      exp?: unknown;
      aud?: unknown;
      iss?: unknown;
    };
    if (typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now()) {
      return null;
    }
    const iss = typeof payload.iss === "string" ? payload.iss : "";
    if (!allowedIssuer(iss)) {
      return null;
    }
    if (payload.role === "authenticated" && payload.aud !== "authenticated") {
      return null;
    }
    return {
      role: typeof payload.role === "string" ? payload.role : null,
      sub: typeof payload.sub === "string" ? payload.sub : null,
    };
  } catch {
    return null;
  }
}

export async function decodeJwtRole(authorization: string | null): Promise<string | null> {
  const claims = await readVerifiedJwt(authorization);
  return claims?.role ?? null;
}

export async function decodeJwtSub(authorization: string | null): Promise<string | null> {
  const claims = await readVerifiedJwt(authorization);
  return claims?.sub ?? null;
}
