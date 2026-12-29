import fs from "node:fs";
import path from "node:path";

import { dbPassword } from "./local-secrets.mjs";

export function dbConfig() {
  const runtimePath = path.join(process.cwd(), ".local", "runtime.json");
  if (fs.existsSync(runtimePath)) {
    try {
      const runtime = JSON.parse(fs.readFileSync(runtimePath, "utf8"));
      if (runtime.db?.password) {
        return runtime.db;
      }
    } catch {
      // Bozuk çalışma dosyasında yerel sır kullanılır.
    }
  }
  return {
    host: "127.0.0.1",
    port: Number(process.env.DRIVEPULSE_DB_PORT ?? 54322),
    user: "postgres",
    password: dbPassword,
    database: "postgres",
  };
}
