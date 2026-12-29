import { handleDiagnoseHttp } from "../../../src/features/vision/engine.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { assertLiveSession, RATE_LIMIT_MESSAGE, readJsonBody, takeEdgeRateLimit } from "../_shared/http.ts";

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  if (request.method === "POST") {
    const taken = takeEdgeRateLimit(request, "diagnose-light", 20, 15 * 60 * 1000);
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
      return new Response(JSON.stringify({ error: "Bu fotoğraf okunamadı. İkaz ışığını yakından ve net çekip yeniden dene." }), {
        status: 413,
        headers: cors,
      });
    }
    body = parsed.body;
  }
  try {
    const result = await handleDiagnoseHttp({
      method: request.method,
      authorization: request.headers.get("authorization"),
      body,
      apiKey: Deno.env.get("GEMINI_API_KEY"),
      supabaseUrl,
      anonKey,
    });
    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: cors,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return new Response(null, { status: 499, headers: cors });
    }
    return new Response(JSON.stringify({ error: "Teşhis şu an alınamadı. Bağlantını kontrol edip yeniden dene." }), {
      status: 502,
      headers: cors,
    });
  }
});
