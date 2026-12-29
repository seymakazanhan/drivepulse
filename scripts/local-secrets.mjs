import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const localDir = path.join(process.cwd(), ".local");

function restrictFile(filePath) {
  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Windows ACL her zaman chmod ile değişmez.
  }
}

function loadOrCreate(name) {
  fs.mkdirSync(localDir, { recursive: true });
  const filePath = path.join(localDir, name);
  if (fs.existsSync(filePath)) {
    const current = fs.readFileSync(filePath, "utf8").trim();
    if (current.length >= 16 && current !== "postgres" && current !== "authenticator") {
      restrictFile(filePath);
      return current;
    }
  }
  const next = crypto.randomBytes(24).toString("base64url");
  fs.writeFileSync(filePath, `${next}\n`, { encoding: "utf8" });
  restrictFile(filePath);
  return next;
}

export const dbPassword = loadOrCreate("db-password");
export const authenticatorPassword = loadOrCreate("authenticator-password");

export function postgresUri(port, password = authenticatorPassword) {
  return `postgres://authenticator:${encodeURIComponent(password)}@127.0.0.1:${port}/postgres`;
}

export function restrictLocalFile(filePath) {
  restrictFile(filePath);
}

export async function rotateLocalDbSecrets(client) {
  await client.query(`alter user postgres password '${dbPassword.replace(/'/g, "''")}'`);
  await client.query(`alter role authenticator password '${authenticatorPassword.replace(/'/g, "''")}'`);
}

export async function connectPostgres(Client, port) {
  const runtimePath = path.join(localDir, "runtime.json");
  const candidates = [dbPassword];
  if (fs.existsSync(runtimePath)) {
    try {
      const runtime = JSON.parse(fs.readFileSync(runtimePath, "utf8"));
      if (runtime?.db?.password) {
        candidates.push(runtime.db.password);
      }
    } catch {
      // Bozuk çalışma dosyası yedek parolaya düşer.
    }
  }
  candidates.push("postgres");
  const tried = new Set();
  let lastError = null;
  for (const password of candidates) {
    if (!password || tried.has(password)) {
      continue;
    }
    tried.add(password);
    const client = new Client({
      host: "127.0.0.1",
      port,
      user: "postgres",
      password,
      database: "postgres",
    });
    try {
      await client.connect();
      return client;
    } catch (error) {
      lastError = error;
      try {
        await client.end();
      } catch {
        // Bağlantı zaten kapalı olabilir.
      }
    }
  }
  throw lastError ?? new Error("Postgres bağlantısı kurulamadı.");
}
