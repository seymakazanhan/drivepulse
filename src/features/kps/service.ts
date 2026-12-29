import { normalizeLicenseSerial } from "../account/profile";

import { isValidTcKimlik, maskBelgeNo, maskTcKimlik, normalizeTcKimlik } from "./tcKimlik";

export type KpsMode = "mock" | "live";
export type KpsStatus = "PENDING" | "VERIFIED" | "REJECTED" | "ERROR";

export type KpsVerifyInput = {
  tcKimlikNo: string;
  belgeNo: string;
};

export type KpsEnv = {
  mode: KpsMode;
  endpoint?: string;
  username?: string;
  password?: string;
};

export type KpsVerifyResult = {
  status: KpsStatus;
  matched: boolean;
  referenceId: string | null;
  raw: {
    mode: KpsMode;
    code: string;
    tc: string | null;
    belge: string | null;
  };
};

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export const MOCK_REJECT_BELGE_NO = "XX000000";

export function readKpsMode(value: string | undefined, options?: { allowMock?: boolean }): KpsMode {
  if (value?.trim().toLowerCase() === "live") {
    return "live";
  }
  return options?.allowMock ? "mock" : "live";
}

export function isLocalKpsRuntime(supabaseUrl: string | undefined): boolean {
  try {
    const host = new URL(supabaseUrl ?? "").hostname.toLowerCase();
    return host === "127.0.0.1" || host === "localhost";
  } catch {
    return false;
  }
}

function ipv4FromMapped(host: string): string | null {
  const mapped = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  return mapped?.[1] ?? null;
}

function isPrivateIpv4(host: string): boolean {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return false;
  }
  const parts = host.split(".").map((item) => Number(item));
  if (parts.some((item) => item > 255)) {
    return true;
  }
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

function isPrivateIpv6(host: string): boolean {
  const value = host.toLowerCase();
  if (value === "::1" || value === "::") {
    return true;
  }
  if (value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe80:") || value.startsWith("fe8") || value.startsWith("fe9") || value.startsWith("fea") || value.startsWith("feb")) {
    return true;
  }
  const mapped = ipv4FromMapped(value);
  return mapped ? isPrivateIpv4(mapped) : false;
}

export function isPrivateAddress(host: string): boolean {
  const value = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!value || value === "localhost" || value.endsWith(".local") || value.endsWith(".internal") || value.endsWith(".localhost")) {
    return true;
  }
  if (/^\d+$/.test(value)) {
    return true;
  }
  return isPrivateIpv4(value) || isPrivateIpv6(value);
}

export function isSafeKpsEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== "https:") {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    return !isPrivateAddress(parsed.hostname);
  } catch {
    return false;
  }
}

async function resolvesToPublicHost(hostname: string): Promise<boolean> {
  if (isPrivateAddress(hostname)) {
    return false;
  }
  const deno = (globalThis as { Deno?: { resolveDns?: (query: string, type: "A" | "AAAA") => Promise<string[]> } }).Deno;
  try {
    if (deno?.resolveDns) {
      const [v4, v6] = await Promise.all([
        deno.resolveDns(hostname, "A").catch(() => [] as string[]),
        deno.resolveDns(hostname, "AAAA").catch(() => [] as string[]),
      ]);
      const addresses = [...v4, ...v6];
      return addresses.length > 0 && addresses.every((item) => !isPrivateAddress(item));
    }
    const proc = (globalThis as { process?: { getBuiltinModule?: (name: string) => { lookup: (host: string, options: { all: true }) => Promise<Array<{ address: string }>> } } }).process;
    const dns = proc?.getBuiltinModule?.("node:dns/promises") ?? proc?.getBuiltinModule?.("dns/promises");
    if (!dns) {
      return false;
    }
    const records = await dns.lookup(hostname, { all: true });
    return records.length > 0 && records.every((item) => !isPrivateAddress(item.address));
  } catch {
    return false;
  }
}

function sanitizedRaw(mode: KpsMode, code: string, input: KpsVerifyInput): KpsVerifyResult["raw"] {
  return {
    mode,
    code,
    tc: maskTcKimlik(input.tcKimlikNo),
    belge: maskBelgeNo(input.belgeNo),
  };
}

export function verifyMock(input: KpsVerifyInput): KpsVerifyResult {
  const tcKimlikNo = normalizeTcKimlik(input.tcKimlikNo);
  const belgeNo = normalizeLicenseSerial(input.belgeNo);
  const safeInput = { tcKimlikNo, belgeNo };
  if (!isValidTcKimlik(tcKimlikNo) || !/^[A-ZÇĞİÖŞÜ]{1,3}\d{6}$/.test(belgeNo)) {
    return {
      status: "REJECTED",
      matched: false,
      referenceId: `mock-${Date.now()}`,
      raw: sanitizedRaw("mock", "format_rejected", safeInput),
    };
  }
  if (belgeNo === MOCK_REJECT_BELGE_NO) {
    return {
      status: "REJECTED",
      matched: false,
      referenceId: `mock-${Date.now()}`,
      raw: sanitizedRaw("mock", "mock_mismatch", safeInput),
    };
  }
  return {
    status: "VERIFIED",
    matched: true,
    referenceId: `mock-${Date.now()}`,
    raw: sanitizedRaw("mock", "mock_match", safeInput),
  };
}

export async function verifyLive(
  input: KpsVerifyInput,
  env: KpsEnv,
  fetchImpl: FetchLike = fetch,
  signal?: AbortSignal,
): Promise<KpsVerifyResult> {
  const tcKimlikNo = normalizeTcKimlik(input.tcKimlikNo);
  const belgeNo = normalizeLicenseSerial(input.belgeNo);
  const safeInput = { tcKimlikNo, belgeNo };
  const endpoint = env.endpoint?.trim() ?? "";
  const username = env.username?.trim() ?? "";
  const password = env.password?.trim() ?? "";
  if (!endpoint || !username || !password || !isSafeKpsEndpoint(endpoint)) {
    return {
      status: "ERROR",
      matched: false,
      referenceId: null,
      raw: sanitizedRaw("live", "kps_not_configured", safeInput),
    };
  }
  const host = new URL(endpoint).hostname;
  if (!(await resolvesToPublicHost(host))) {
    return {
      status: "ERROR",
      matched: false,
      referenceId: null,
      raw: sanitizedRaw("live", "kps_not_configured", safeInput),
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort);
  try {
    const token = typeof btoa === "function" ? btoa(`${username}:${password}`) : Buffer.from(`${username}:${password}`).toString("base64");
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Basic ${token}`,
      },
      body: JSON.stringify({
        tcKimlikNo,
        belgeNo,
      }),
      signal: controller.signal,
      redirect: "error",
    });
    if (!response.ok) {
      return {
        status: "ERROR",
        matched: false,
        referenceId: null,
        raw: sanitizedRaw("live", `http_${response.status}`, safeInput),
      };
    }
    const payload = (await response.json().catch(() => null)) as { verified?: unknown; referenceId?: unknown } | null;
    const verified = payload?.verified === true;
    const referenceId = typeof payload?.referenceId === "string" ? payload.referenceId.slice(0, 80) : null;
    return {
      status: verified ? "VERIFIED" : "REJECTED",
      matched: verified,
      referenceId,
      raw: sanitizedRaw("live", verified ? "live_match" : "live_mismatch", safeInput),
    };
  } catch {
    return {
      status: "ERROR",
      matched: false,
      referenceId: null,
      raw: sanitizedRaw("live", "live_unreachable", safeInput),
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function verifyDriverLicense(input: KpsVerifyInput, env: KpsEnv, fetchImpl?: FetchLike, signal?: AbortSignal): Promise<KpsVerifyResult> {
  if (env.mode === "live") {
    return verifyLive(input, env, fetchImpl, signal);
  }
  return verifyMock(input);
}
