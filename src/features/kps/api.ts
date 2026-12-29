import { z } from "zod";

import { getSupabase, SupabaseConfigError } from "../../services/supabase";

import { isFriendlyKpsError, KPS_FAILED } from "./errors";
import type { KpsStatus } from "./service";

const responseSchema = z.object({
  status: z.enum(["PENDING", "VERIFIED", "REJECTED", "ERROR"]),
  message: z.string().min(1),
  mode: z.enum(["mock", "live"]),
  maskedTc: z.string().nullable().optional(),
  maskedBelge: z.string().nullable().optional(),
});

export type KpsClientResult = {
  status: KpsStatus;
  message: string;
  mode: "mock" | "live";
  maskedTc: string | null;
  maskedBelge: string | null;
};

async function messageFromInvoke(error: unknown): Promise<string> {
  const context = typeof error === "object" && error != null && "context" in error ? (error as { context?: unknown }).context : null;
  if (context instanceof Response) {
    const payload = (await context.clone().json().catch(() => null)) as { error?: unknown } | null;
    if (payload && typeof payload.error === "string" && isFriendlyKpsError(payload.error)) {
      return payload.error;
    }
  }
  return KPS_FAILED;
}

export async function verifyOwnLicense(signal?: AbortSignal): Promise<KpsClientResult> {
  return invokeVerify({}, signal);
}

export async function verifyLicenseForUser(userId: string, signal?: AbortSignal): Promise<KpsClientResult> {
  return invokeVerify({ userId }, signal);
}

async function invokeVerify(body: { userId?: string }, signal?: AbortSignal): Promise<KpsClientResult> {
  try {
    const { data, error } = await getSupabase().functions.invoke("verify-license", {
      body,
      signal,
      timeout: 20_000,
    });
    if (error) {
      throw new Error(await messageFromInvoke(error));
    }
    const parsed = responseSchema.safeParse(data);
    if (!parsed.success) {
      throw new Error(KPS_FAILED);
    }
    return {
      status: parsed.data.status,
      message: parsed.data.message,
      mode: parsed.data.mode,
      maskedTc: parsed.data.maskedTc ?? null,
      maskedBelge: parsed.data.maskedBelge ?? null,
    };
  } catch (error) {
    if (error instanceof SupabaseConfigError || (error instanceof Error && error.name === "AbortError")) {
      throw error;
    }
    if (error instanceof Error && isFriendlyKpsError(error.message)) {
      throw error;
    }
    throw new Error(KPS_FAILED);
  }
}
