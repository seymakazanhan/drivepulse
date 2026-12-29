import { handleKpsHttp } from "../../../src/features/kps/engine.ts";
import { isLocalKpsRuntime, readKpsMode, type KpsVerifyResult } from "../../../src/features/kps/service.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { assertLiveSession, RATE_LIMIT_MESSAGE, readJsonBody, takeEdgeRateLimit } from "../_shared/http.ts";

async function applyWithServiceRole(userId: string, result: KpsVerifyResult) {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !serviceKey) {
    throw new Error("kps_store_missing");
  }
  const response = await fetch(`${url.replace(/\/$/, "")}/rest/v1/rpc/apply_kps_verification`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      target_user: userId,
      next_status: result.status,
      reference_id: result.referenceId,
      raw_response: result.raw,
      failed: result.status === "REJECTED",
    }),
  });
  if (!response.ok) {
    throw new Error("kps_store_failed");
  }
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (request.method === "POST") {
    const taken = takeEdgeRateLimit(request, "verify-license", 8, 15 * 60 * 1000);
    if (!taken.ok) {
      return new Response(JSON.stringify({ error: RATE_LIMIT_MESSAGE }), {
        status: 429,
        headers: { ...cors, "retry-after": String(taken.retryAfter) },
      });
    }
  }
  if (request.method === "POST" && !(await assertLiveSession(request.headers.get("authorization"), supabaseUrl, anonKey))) {
    return new Response(JSON.stringify({ error: "Oturumun kapandı. Giriş yapıp yeniden dene." }), {
      status: 401,
      headers: cors,
    });
  }
  let body: unknown = null;
  if (request.method === "POST") {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return new Response(JSON.stringify({ error: "Ehliyet doğrulaması şu an yapılamadı. Bağlantını kontrol edip yeniden dene." }), {
        status: 413,
        headers: cors,
      });
    }
    body = parsed.body;
  }
  try {
    const result = await handleKpsHttp({
      method: request.method,
      authorization: request.headers.get("authorization"),
      body,
      env: {
        mode: readKpsMode(Deno.env.get("KPS_MODE"), { allowMock: isLocalKpsRuntime(supabaseUrl) }),
        endpoint: Deno.env.get("KPS_ENDPOINT"),
        username: Deno.env.get("KPS_USERNAME"),
        password: Deno.env.get("KPS_PASSWORD"),
      },
      supabaseUrl,
      anonKey,
      applyResult: applyWithServiceRole,
    });
    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: cors,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return new Response(null, { status: 499, headers: cors });
    }
    return new Response(JSON.stringify({ error: "Ehliyet doğrulaması şu an yapılamadı. Bağlantını kontrol edip yeniden dene." }), {
      status: 502,
      headers: cors,
    });
  }
});
