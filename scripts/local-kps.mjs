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

export async function applyKpsResult(userId, result) {
  await getPool().query("select public.apply_kps_verification($1, $2, $3, $4::jsonb, $5)", [
    userId,
    result.status,
    result.referenceId,
    JSON.stringify(result.raw ?? {}),
    result.status === "REJECTED",
  ]);
}
