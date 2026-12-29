import pg from "pg";

import { dbConfig } from "./db-config.mjs";
import { assertFreshSession, readJwt } from "./local-auth.mjs";

const { Pool } = pg;
let pool;

function getPool() {
  if (!pool) {
    pool = new Pool(dbConfig());
  }
  return pool;
}

function bearer(req) {
  const header = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  return header.replace(/^Bearer\s+/i, "");
}

export function isSuperAdminRole(role) {
  return role === "admin" || role === "super_admin";
}

export function isStaffRole(role) {
  return role === "staff" || isSuperAdminRole(role);
}

export async function readActorRole(req) {
  const payload = readJwt(bearer(req));
  if (!payload?.sub || !(await assertFreshSession(payload))) {
    return { userId: null, role: "anon" };
  }
  const found = await getPool().query(`select role from public.profiles where id = $1`, [payload.sub]);
  return { userId: payload.sub, role: found.rows[0]?.role ?? "user" };
}

export function restResource(resource) {
  return String(resource ?? "").split("?")[0].replace(/^\//, "");
}

function tableOf(resource) {
  return restResource(resource).split("/")[0];
}

export async function guardAdminRest(req, resource, body) {
  const table = tableOf(resource);
  const method = String(req.method ?? "GET").toUpperCase();
  const write = method === "POST" || method === "PATCH" || method === "PUT" || method === "DELETE";
  const actor = await readActorRole(req);
  const superAdmin = isSuperAdminRole(actor.role);
  const staffOnly = actor.role === "staff";

  if (table === "audit_logs" && !superAdmin) {
    return { status: 403, body: { message: "İşlem kayıtları yalnızca süper yöneticiye açık." } };
  }

  if (!write) {
    return null;
  }

  if (staffOnly && (table === "cars" || table === "support_requests" || table === "faq_items" || table === "faq_questions")) {
    return { status: 403, body: { message: "Personel bu kaydı değiştiremez. Yalnızca rezervasyon ve ehliyetleri görüntüleyebilir." } };
  }

  if (table === "cars" && write && actor.role !== "user" && !superAdmin && actor.role !== "anon") {
    return { status: 403, body: { message: "Araç ve fiyat ayarlarını yalnızca süper yönetici değiştirebilir." } };
  }

  if (table === "bookings" && (method === "PATCH" || method === "PUT" || method === "DELETE")) {
    const changingStatus = body && typeof body === "object" && "status" in body;
    if (changingStatus && staffOnly) {
      return { status: 403, body: { message: "Personel rezervasyonları yalnızca görüntüleyebilir." } };
    }
  }

  if (table === "profiles" && (method === "PATCH" || method === "PUT") && body && typeof body === "object") {
    if ("role" in body && !superAdmin) {
      return { status: 403, body: { message: "Rol değişikliğini yalnızca süper yönetici yapabilir." } };
    }
    if ("license_status" in body && staffOnly) {
      const target = String(resource ?? "").match(/id=eq\.([0-9a-f-]{36})/i)?.[1] ?? null;
      if (!target || target !== actor.userId || body.license_status === "valid") {
        return { status: 403, body: { message: "Ehliyet onayını yalnızca süper yönetici değiştirebilir." } };
      }
    }
  }

  return null;
}
