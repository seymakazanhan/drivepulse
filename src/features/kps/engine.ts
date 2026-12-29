import { z } from "zod";

import { decodeJwtRole, decodeJwtSub } from "../auth/jwt";

import {
  KPS_AUTH,
  KPS_DENIED,
  KPS_FAILED,
  KPS_LOCKED,
  KPS_MISSING,
  kpsUserMessage,
} from "./errors";
import { verifyDriverLicense, type KpsEnv, type KpsVerifyResult } from "./service";
import { maskBelgeNo, maskTcKimlik } from "./tcKimlik";

const requestSchema = z.object({
  userId: z.string().uuid().optional(),
});

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type KpsTarget = {
  id: string;
  role: string;
  tcKimlikNo: string | null;
  belgeNo: string | null;
  failCount: number;
  lockedUntil: string | null;
};

export type KpsHttpInput = {
  method: string;
  authorization: string | null;
  body: unknown;
  env: KpsEnv;
  supabaseUrl: string;
  anonKey: string;
  applyResult: (userId: string, result: KpsVerifyResult) => Promise<void>;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
};

export type KpsHttpBody = {
  status?: KpsVerifyResult["status"];
  message?: string;
  mode?: KpsEnv["mode"];
  maskedTc?: string | null;
  maskedBelge?: string | null;
  error?: string;
};

function restBase(url: string): string {
  const trimmed = url.replace(/\/$/, "");
  if (/\/rest\/v1$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const local = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
    if (local && parsed.port && parsed.port !== "54321") {
      return trimmed;
    }
  } catch {
    return `${trimmed}/rest/v1`;
  }
  return `${trimmed}/rest/v1`;
}

async function loadProfile(input: {
  supabaseUrl: string;
  anonKey: string;
  authorization: string;
  userId: string;
  fetchImpl: FetchLike;
  signal?: AbortSignal;
}): Promise<KpsTarget | null> {
  const response = await input.fetchImpl(`${restBase(input.supabaseUrl)}/rpc/read_kps_profile`, {
    method: "POST",
    headers: {
      apikey: input.anonKey,
      Authorization: input.authorization,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ target_user: input.userId }),
    signal: input.signal,
  });
  if (response.status === 401 || response.status === 403) {
    return null;
  }
  if (!response.ok) {
    throw new Error(KPS_FAILED);
  }
  const rows = (await response.json()) as unknown;
  const row = Array.isArray(rows) ? rows[0] : null;
  if (typeof row !== "object" || row == null || !("id" in row) || typeof row.id !== "string") {
    return null;
  }
  return {
    id: row.id,
    role: "role" in row && typeof row.role === "string" ? row.role : "user",
    tcKimlikNo: "tc_kimlik_no" in row && typeof row.tc_kimlik_no === "string" ? row.tc_kimlik_no : null,
    belgeNo: "license_serial" in row && typeof row.license_serial === "string" ? row.license_serial : null,
    failCount: "kps_fail_count" in row && Number.isFinite(Number(row.kps_fail_count)) ? Number(row.kps_fail_count) : 0,
    lockedUntil: "kps_locked_until" in row && typeof row.kps_locked_until === "string" ? row.kps_locked_until : null,
  };
}

export async function handleKpsHttp(input: KpsHttpInput): Promise<{ status: number; body: KpsHttpBody }> {
  try {
    if (input.method !== "POST") {
      return { status: 405, body: { error: KPS_FAILED } };
    }
    if ((await decodeJwtRole(input.authorization)) !== "authenticated" || !input.authorization) {
      return { status: 401, body: { error: KPS_AUTH } };
    }
    const actorId = await decodeJwtSub(input.authorization);
    if (!actorId) {
      return { status: 401, body: { error: KPS_AUTH } };
    }
    const parsed = requestSchema.safeParse(input.body ?? {});
    if (!parsed.success) {
      return { status: 400, body: { error: KPS_FAILED } };
    }
    const fetchImpl = input.fetchImpl ?? fetch;
    const actor = await loadProfile({
      supabaseUrl: input.supabaseUrl,
      anonKey: input.anonKey,
      authorization: input.authorization,
      userId: actorId,
      fetchImpl,
      signal: input.signal,
    });
    if (!actor) {
      return { status: 401, body: { error: KPS_AUTH } };
    }
    const targetId = parsed.data.userId ?? actorId;
    if (targetId !== actorId && actor.role !== "admin" && actor.role !== "super_admin") {
      return { status: 403, body: { error: KPS_DENIED } };
    }
    const target =
      targetId === actorId
        ? actor
        : await loadProfile({
            supabaseUrl: input.supabaseUrl,
            anonKey: input.anonKey,
            authorization: input.authorization,
            userId: targetId,
            fetchImpl,
            signal: input.signal,
          });
    if (!target) {
      return { status: 403, body: { error: KPS_DENIED } };
    }
    if (target.lockedUntil && Date.parse(target.lockedUntil) > Date.now()) {
      return { status: 429, body: { error: KPS_LOCKED } };
    }
    if (!target.tcKimlikNo || !target.belgeNo) {
      return { status: 400, body: { error: KPS_MISSING } };
    }

    const result = await verifyDriverLicense(
      { tcKimlikNo: target.tcKimlikNo, belgeNo: target.belgeNo },
      input.env,
      fetchImpl,
      input.signal,
    );
    await input.applyResult(target.id, result);
    const mode = input.env.mode === "live" ? "live" : "mock";
    return {
      status: 200,
      body: {
        status: result.status,
        message: kpsUserMessage(result.status, mode),
        mode,
        maskedTc: maskTcKimlik(target.tcKimlikNo),
        maskedBelge: maskBelgeNo(target.belgeNo),
      },
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    return { status: 502, body: { error: KPS_FAILED } };
  }
}
