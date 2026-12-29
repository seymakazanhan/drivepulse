import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { execSync } from "node:child_process";

import { POSTGREST_CORS_ORIGINS } from "./cors-origins.mjs";
import { jwtSecret } from "./jwt-secret.mjs";
import { dbPassword, postgresUri, restrictLocalFile } from "./local-secrets.mjs";

const root = process.cwd();
const localDir = path.join(root, ".local");
const runtimePath = path.join(localDir, "runtime.json");
const postgresPort = 54322;
const postgrestPort = 54323;
const gatewayPort = 54321;

function signJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const data = `${header}.${body}`;
  const signature = crypto.createHmac("sha256", jwtSecret).update(data).digest("base64url");
  return `${data}.${signature}`;
}

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" }, () => {
      socket.end();
      resolve(true);
    });
    socket.on("error", () => resolve(false));
  });
}

async function waitFor(check, label) {
  const started = Date.now();
  while (Date.now() - started < 30000) {
    if (await check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(`${label} hazır olmadı.`);
}

function pidsOnPort(port) {
  try {
    const out = execSync(
      `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique"`,
      { encoding: "utf8" },
    );
    return [...new Set(out.split(/\s+/).map((value) => Number(value)).filter((value) => Number.isInteger(value) && value > 0))];
  } catch {
    return [];
  }
}

function stopPort(port) {
  for (const pid of pidsOnPort(port)) {
    try {
      process.kill(pid);
    } catch {
      // Süreç zaten kapanmış olabilir.
    }
  }
}

function findPostgrest(dir) {
  if (!fs.existsSync(dir)) {
    return null;
  }
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = findPostgrest(full);
      if (nested) {
        return nested;
      }
    } else if (entry.name.toLowerCase() === "postgrest.exe") {
      return full;
    }
  }
  return null;
}

function spawnDetached(command, args, env, logName) {
  fs.mkdirSync(localDir, { recursive: true });
  const logFd = fs.openSync(path.join(localDir, logName), "a");
  const child = spawn(command, args, {
    detached: true,
    windowsHide: true,
    stdio: ["ignore", logFd, logFd],
    env: { ...process.env, ...env },
  });
  child.unref();
}

function writeEnv(anonKey) {
  const envPath = path.join(root, ".env");
  const current = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const gemini = current.match(/^GEMINI_API_KEY=(.*)$/m)?.[1];
  const geminiLine = gemini ? `GEMINI_API_KEY=${gemini}\n` : "";
  const kpsMode = current.match(/^KPS_MODE=(.*)$/m)?.[1] ?? "mock";
  const kpsEndpoint = current.match(/^KPS_ENDPOINT=(.*)$/m)?.[1] ?? "";
  const kpsUser = current.match(/^KPS_USERNAME=(.*)$/m)?.[1] ?? "";
  const kpsPassword = current.match(/^KPS_PASSWORD=(.*)$/m)?.[1] ?? "";
  const currentAdmin = current.match(/^EXPO_PUBLIC_ADMIN_PATH=(.*)$/m)?.[1]?.trim() ?? "";
  const adminPath =
    currentAdmin && currentAdmin !== "dp-ops-7k2m" ? currentAdmin : `dp-ops-${crypto.randomBytes(4).toString("hex")}`;
  const iyzicoKey = current.match(/^IYZICO_API_KEY=(.*)$/m)?.[1] ?? "";
  const iyzicoSecret = current.match(/^IYZICO_SECRET_KEY=(.*)$/m)?.[1] ?? "";
  const iyzicoBase = current.match(/^IYZICO_BASE_URL=(.*)$/m)?.[1] ?? "https://sandbox-api.iyzipay.com";
  const iyzicoCallback = current.match(/^IYZICO_CALLBACK_BASE=(.*)$/m)?.[1] ?? `http://127.0.0.1:${gatewayPort}`;
  const webUrl = current.match(/^EXPO_PUBLIC_WEB_URL=(.*)$/m)?.[1] ?? "http://localhost:8081";
  fs.writeFileSync(
    envPath,
    `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:${gatewayPort}\nEXPO_PUBLIC_SUPABASE_ANON_KEY=${anonKey}\nEXPO_PUBLIC_ADMIN_PATH=${adminPath}\n${geminiLine}KPS_MODE=${kpsMode}\nKPS_ENDPOINT=${kpsEndpoint}\nKPS_USERNAME=${kpsUser}\nKPS_PASSWORD=${kpsPassword}\nIYZICO_API_KEY=${iyzicoKey}\nIYZICO_SECRET_KEY=${iyzicoSecret}\nIYZICO_BASE_URL=${iyzicoBase}\nIYZICO_CALLBACK_BASE=${iyzicoCallback}\nEXPO_PUBLIC_WEB_URL=${webUrl}\n`,
  );
}

if (!(await portOpen(postgresPort))) {
  throw new Error("Postgres kapalı. Önce npm run db:local çalıştır.");
}

stopPort(gatewayPort);
stopPort(postgrestPort);
await waitFor(async () => !(await portOpen(gatewayPort)) && !(await portOpen(postgrestPort)), "Eski API");

const binary = findPostgrest(path.join(localDir, "bin"));
if (!binary) {
  throw new Error("postgrest.exe bulunamadı.");
}
const postgresBin = path.join(root, "node_modules", "@embedded-postgres", "windows-x64", "native", "bin");
spawnDetached(binary, [], {
  PATH: `${postgresBin};${process.env.PATH ?? ""}`,
  PGRST_DB_URI: postgresUri(postgresPort),
  PGRST_DB_SCHEMAS: "public",
  PGRST_DB_ANON_ROLE: "anon",
  PGRST_DB_EXTRA_SEARCH_PATH: "public",
  PGRST_DB_PRE_REQUEST: "public.check_session_fresh",
  PGRST_SERVER_HOST: "127.0.0.1",
  PGRST_SERVER_PORT: String(postgrestPort),
  PGRST_JWT_SECRET: jwtSecret,
  PGRST_JWT_SECRET_IS_BASE64: "false",
  PGRST_SERVER_CORS_ALLOWED_ORIGINS: POSTGREST_CORS_ORIGINS,
}, "postgrest.log");
await waitFor(() => portOpen(postgrestPort), "PostgREST");

spawnDetached(process.execPath, ["--experimental-strip-types", path.join(root, "scripts", "gateway.mjs")], {
  DRIVEPULSE_UPSTREAM_PORT: String(postgrestPort),
  DRIVEPULSE_GATEWAY_PORT: String(gatewayPort),
  JWT_SECRET: jwtSecret,
}, "gateway.log");
await waitFor(() => portOpen(gatewayPort), "API kapısı");

const now = Math.floor(Date.now() / 1000);
const anonKey = signJwt({ role: "anon", iss: "drivepulse-local", iat: now, exp: now + 60 * 60 * 24 * 365 });
const userA = signJwt({
  role: "authenticated",
  sub: "20000000-0000-4000-8000-00000000000a",
  aud: "authenticated",
  iss: "drivepulse-local",
  iat: now,
  exp: now + 60 * 60 * 24,
});
const userB = signJwt({
  role: "authenticated",
  sub: "20000000-0000-4000-8000-00000000000b",
  aud: "authenticated",
  iss: "drivepulse-local",
  iat: now,
  exp: now + 60 * 60 * 24,
});
const runtime = fs.existsSync(runtimePath) ? JSON.parse(fs.readFileSync(runtimePath, "utf8")) : { db: {} };
runtime.tokens = { userA, userB };
if (runtime.db) {
  runtime.db.password = dbPassword;
}
fs.writeFileSync(runtimePath, `${JSON.stringify(runtime, null, 2)}\n`);
restrictLocalFile(runtimePath);
writeEnv(anonKey);
console.log("READY API yeniden başladı.");
