import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

import { POSTGREST_CORS_ORIGINS } from "./cors-origins.mjs";
import { jwtSecret } from "./jwt-secret.mjs";
import { connectPostgres, dbPassword, postgresUri, restrictLocalFile, rotateLocalDbSecrets } from "./local-secrets.mjs";
import { verifyPhase2 } from "./verify-phase2.mjs";

const { Client } = pg;

const root = process.cwd();
const localDir = path.join(root, ".local");
const dataDir = path.join(localDir, "pgdata");
const binDir = path.join(localDir, "bin");
const runtimePath = path.join(localDir, "runtime.json");
const postgresPort = 54322;
const postgrestPort = 54323;
const gatewayPort = 54321;
const shimSql = `
create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text unique
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;

grant usage on schema public to anon, authenticated, service_role, authenticator;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant anon to authenticator;
grant authenticated to authenticator;
grant service_role to authenticator;
`;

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
  while (Date.now() - started < 60000) {
    if (await check()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`${label} hazır olmadı.`);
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

async function ensurePostgrest() {
  const existing = findPostgrest(binDir);
  if (existing) {
    return existing;
  }
  fs.mkdirSync(binDir, { recursive: true });
  const releaseResponse = await fetch("https://api.github.com/repos/PostgREST/postgrest/releases/latest", {
    headers: { Accept: "application/vnd.github+json", "User-Agent": "drivepulse-local" },
  });
  if (!releaseResponse.ok) {
    throw new Error(`PostgREST sürümü alınamadı: ${releaseResponse.status}`);
  }
  const release = await releaseResponse.json();
  const asset = release.assets.find((item) => /windows-x(86-)?64\.zip$/.test(item.name));
  if (!asset) {
    throw new Error("PostgREST Windows paketi bulunamadı.");
  }
  const zipPath = path.join(binDir, asset.name);
  const download = await fetch(asset.browser_download_url);
  if (!download.ok) {
    throw new Error(`PostgREST indirilemedi: ${download.status}`);
  }
  fs.writeFileSync(zipPath, Buffer.from(await download.arrayBuffer()));
  await new Promise((resolve, reject) => {
    const extractor = spawn(
      "powershell",
      ["-NoProfile", "-Command", `Expand-Archive -Force -Path '${zipPath}' -DestinationPath '${binDir}'`],
      { stdio: "inherit" },
    );
    extractor.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("PostgREST arşivi açılamadı."))));
  });
  const binary = findPostgrest(binDir);
  if (!binary) {
    throw new Error("postgrest.exe bulunamadı.");
  }
  return binary;
}

function spawnDetached(command, args, env, logName) {
  fs.mkdirSync(localDir, { recursive: true });
  const logPath = path.join(localDir, logName);
  const logFd = fs.openSync(logPath, "a");
  const child = spawn(command, args, {
    detached: true,
    windowsHide: true,
    stdio: ["ignore", logFd, logFd],
    env: { ...process.env, ...env },
  });
  child.unref();
}

async function ensureRole(client, name, sql) {
  const existing = await client.query("select 1 from pg_roles where rolname = $1", [name]);
  if (existing.rowCount === 0) {
    await client.query(sql);
  }
}

async function applyMigrations(client) {
  await ensureRole(client, "anon", "create role anon nologin noinherit");
  await ensureRole(client, "authenticated", "create role authenticated nologin noinherit");
  await ensureRole(client, "service_role", "create role service_role nologin noinherit bypassrls");
  await ensureRole(client, "authenticator", "create role authenticator noinherit login password 'authenticator'");
  await client.query(`alter table auth.users add column if not exists sessions_invalid_before timestamptz`);

  await client.query(shimSql);
  await client.query(`
    create table if not exists public.schema_migrations (
      filename text primary key,
      applied_at timestamptz not null default now()
    );
    alter table public.schema_migrations enable row level security;
    revoke all on table public.schema_migrations from public, anon, authenticated;
  `);

  const migrationDir = path.join(root, "supabase", "migrations");
  const files = fs.readdirSync(migrationDir).filter((file) => file.endsWith(".sql")).sort();
  const applied = await client.query("select filename from public.schema_migrations");
  const done = new Set(applied.rows.map((row) => row.filename));

  if (done.size === 0) {
    const cars = await client.query("select to_regclass('public.cars') as cars");
    if (cars.rows[0].cars) {
      for (const file of files.filter((name) => name.startsWith("20251216120"))) {
        await client.query(
          "insert into public.schema_migrations (filename) values ($1) on conflict do nothing",
          [file],
        );
        done.add(file);
      }
      console.log("Mevcut şema faz 2 olarak işaretlendi.");
    }
  }

  for (const file of files) {
    if (done.has(file)) {
      continue;
    }
    console.log(`migration ${file}`);
    await client.query("begin");
    try {
      await client.query(fs.readFileSync(path.join(migrationDir, file), "utf8"));
      await client.query("insert into public.schema_migrations (filename) values ($1)", [file]);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
}

export async function migrateOnly() {
  const client = await connectPostgres(Client, postgresPort);
  try {
    await applyMigrations(client);
    await rotateLocalDbSecrets(client);
  } finally {
    await client.end();
  }
}

function writeEnv(anonKey) {
  const envPath = path.join(root, ".env");
  const current = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const remote = current.match(/^EXPO_PUBLIC_SUPABASE_URL=(https:\/\/\S+)/m)?.[1];
  if (remote && !remote.includes("YOUR_PROJECT")) {
    console.log("Mevcut uzak Supabase adresi korunuyor.");
    return;
  }
  const gemini = current.match(/^GEMINI_API_KEY=(.*)$/m)?.[1];
  const geminiLine = gemini ? `GEMINI_API_KEY=${gemini}\n` : "";
  const kpsMode = current.match(/^KPS_MODE=(.*)$/m)?.[1] ?? "mock";
  const kpsEndpoint = current.match(/^KPS_ENDPOINT=(.*)$/m)?.[1];
  const kpsUser = current.match(/^KPS_USERNAME=(.*)$/m)?.[1];
  const kpsPassword = current.match(/^KPS_PASSWORD=(.*)$/m)?.[1];
  const currentAdmin = current.match(/^EXPO_PUBLIC_ADMIN_PATH=(.*)$/m)?.[1]?.trim() ?? "";
  const adminPath =
    currentAdmin && currentAdmin !== "dp-ops-7k2m" ? currentAdmin : `dp-ops-${crypto.randomBytes(4).toString("hex")}`;
  const iyzicoKey = current.match(/^IYZICO_API_KEY=(.*)$/m)?.[1] ?? "";
  const iyzicoSecret = current.match(/^IYZICO_SECRET_KEY=(.*)$/m)?.[1] ?? "";
  const iyzicoBase = current.match(/^IYZICO_BASE_URL=(.*)$/m)?.[1] ?? "https://sandbox-api.iyzipay.com";
  const iyzicoCallback = current.match(/^IYZICO_CALLBACK_BASE=(.*)$/m)?.[1] ?? `http://127.0.0.1:${gatewayPort}`;
  const webUrl = current.match(/^EXPO_PUBLIC_WEB_URL=(.*)$/m)?.[1] ?? "http://localhost:8081";
  const kpsLines = [
    `KPS_MODE=${kpsMode}`,
    kpsEndpoint != null ? `KPS_ENDPOINT=${kpsEndpoint}` : "KPS_ENDPOINT=",
    kpsUser != null ? `KPS_USERNAME=${kpsUser}` : "KPS_USERNAME=",
    kpsPassword != null ? `KPS_PASSWORD=${kpsPassword}` : "KPS_PASSWORD=",
  ].join("\n");
  fs.writeFileSync(
    envPath,
    `EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:${gatewayPort}\nEXPO_PUBLIC_SUPABASE_ANON_KEY=${anonKey}\nEXPO_PUBLIC_ADMIN_PATH=${adminPath}\n${geminiLine}${kpsLines}\nIYZICO_API_KEY=${iyzicoKey}\nIYZICO_SECRET_KEY=${iyzicoSecret}\nIYZICO_BASE_URL=${iyzicoBase}\nIYZICO_CALLBACK_BASE=${iyzicoCallback}\nEXPO_PUBLIC_WEB_URL=${webUrl}\n`,
  );
}

async function startPostgres() {
  if (await portOpen(postgresPort)) {
    console.log("Postgres zaten dinliyor.");
    return;
  }
  fs.mkdirSync(localDir, { recursive: true });
  const postgresLog = fs.createWriteStream(path.join(localDir, "postgres.log"), { flags: "a" });
  const server = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: dbPassword,
    port: postgresPort,
    persistent: true,
    autoRehydrateSymlinks: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: (message) => postgresLog.write(`${message}\n`),
    onError: (message) => postgresLog.write(`${message}\n`),
  });
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    await server.initialise();
  }
  await server.start();
  await waitFor(() => portOpen(postgresPort), "Postgres");
}

async function main() {
  await startPostgres();
  const client = await connectPostgres(Client, postgresPort);
  try {
    await applyMigrations(client);
    await rotateLocalDbSecrets(client);
  } finally {
    await client.end();
  }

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

  fs.mkdirSync(localDir, { recursive: true });
  fs.writeFileSync(
    runtimePath,
    JSON.stringify(
      {
        db: {
          host: "127.0.0.1",
          port: postgresPort,
          user: "postgres",
          password: dbPassword,
          database: "postgres",
        },
        tokens: { userA, userB },
      },
      null,
      2,
    ),
  );
  restrictLocalFile(runtimePath);
  writeEnv(anonKey);

  if (!(await portOpen(postgrestPort))) {
    const binary = await ensurePostgrest();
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
  }

  if (!(await portOpen(gatewayPort))) {
    spawnDetached(process.execPath, ["--experimental-strip-types", path.join(root, "scripts", "gateway.mjs")], {
      DRIVEPULSE_UPSTREAM_PORT: String(postgrestPort),
      DRIVEPULSE_GATEWAY_PORT: String(gatewayPort),
      JWT_SECRET: jwtSecret,
    }, "gateway.log");
    await waitFor(() => portOpen(gatewayPort), "API kapısı");
  }

  await verifyPhase2();
  console.log("READY yerel veritabanı ayakta.");
  await new Promise(() => {});
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack ?? error.message : error);
    process.exit(1);
  });
}
