import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { register } from "node:module";

import pg from "pg";

register("./ts-resolve-hook.mjs", import.meta.url);

const { jwtSecret } = await import("./jwt-secret.mjs");
process.env.JWT_SECRET = jwtSecret;

const { migrateOnly } = await import("./local-db.mjs");
const { parseMechanicContext } = await import("../src/features/diagnostics/context.ts");
const { serviceLabel, urgencyLevel } = await import("../src/features/diagnostics/history.ts");
const {
  VISION_AUTH,
  VISION_FAILED,
  VISION_IMAGE,
  VISION_NOT_READY,
  VISION_VEHICLE,
} = await import("../src/features/vision/errors.ts");
const {
  VISION_JPEG_QUALITY,
  VISION_MAX_WIDTH,
  compressionPlan,
  isJpegBase64,
  mediaUrlFor,
  parseCaptureDraft,
  parseJpegPayload,
} = await import("../src/features/vision/image.ts");
const {
  diagnosticInsert,
  jsonFromModel,
  parseVisionReport,
  resultCards,
  urgencyCopy,
  withTirePressure,
} = await import("../src/features/vision/report.ts");
const { diagnosisPrompt, parseVehicleRow, psiToken, selectRental } = await import("../src/features/vision/vehicle.ts");
const { GEMINI_MODEL, decodeJwtRole, geminiRequestBody, handleDiagnoseHttp, readDiagnoseRequest, textFromGemini } = await import(
  "../src/features/vision/engine.ts"
);

const { Client } = pg;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function bearer(role: string) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      role,
      sub: "20000000-0000-4000-8000-00000000000a",
      aud: role === "authenticated" ? "authenticated" : undefined,
      iss: "drivepulse-local",
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  ).toString("base64url");
  const data = `${header}.${body}`;
  const signature = crypto.createHmac("sha256", jwtSecret).update(data).digest("base64url");
  return `Bearer ${data}.${signature}`;
}

function fakeJpeg() {
  return `/9j/${"A".repeat(60)}`;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const now = new Date("2026-12-16T12:00:00.000Z");
const carId = "10000000-0000-4000-8000-000000000099";
const bookingId = "10000000-0000-4000-8000-000000000098";
const otherBooking = "10000000-0000-4000-8000-000000000097";

function trip(id: string, startsAt: string, endsAt: string, status: "active" | "completed" | "cancelled" = "active") {
  return {
    id,
    carId,
    brand: "BMW",
    model: "520i",
    psi: 34,
    imageUrl: null,
    pnr: "DP-TEST",
    startsAt: new Date(startsAt),
    endsAt: new Date(endsAt),
    total: 1000,
    status,
  };
}

const renting = trip(bookingId, "2026-12-16T08:00:00.000Z", "2026-12-18T08:00:00.000Z");
const laterRenting = trip(otherBooking, "2026-12-16T10:00:00.000Z", "2026-12-18T08:00:00.000Z");
const upcoming = trip("10000000-0000-4000-8000-000000000096", "2026-12-20T08:00:00.000Z", "2026-12-22T08:00:00.000Z");
const context = parseMechanicContext({
  brand: "BMW",
  model: "520i",
  psi: "34",
  carId,
  bookingId,
});
assert(context, "Aktif kiralama bağlamı okunmadı.");

assert(compressionPlan(4032).resizeWidth === VISION_MAX_WIDTH && compressionPlan(4032).quality === VISION_JPEG_QUALITY, "Geniş fotoğraf 1024 piksele indirilmedi.");
assert(compressionPlan(800).resizeWidth === null && VISION_JPEG_QUALITY === 0.8 && VISION_MAX_WIDTH === 1024, "Dar fotoğraf yeniden büyütülüyor.");
assert(parseCaptureDraft({ uri: "file://dash.jpg", width: 4032, height: 3024, mimeType: "image/heic" })?.width === 4032, "Kamera karesi kabul edilmedi.");
assert(parseCaptureDraft({ uri: "file://dash.gif", width: 800, height: 600, mimeType: "image/gif" }) === null, "GIF teşhise girdi.");
assert(parseCaptureDraft({ uri: "file://dash.jpg", width: 800, height: 600, fileSize: 21_000_000 }) === null, "20 MB üstü kaynak kabul edildi.");
const jpeg = fakeJpeg();
assert(isJpegBase64(jpeg), "JPEG imzası tanınmadı.");
const payload = parseJpegPayload({ base64: jpeg, width: 1024, height: 768 });
assert(payload?.byteLength === 48 && payload.width === 1024, "Sıkıştırılmış JPEG ölçülmedi.");
assert(parseJpegPayload({ base64: jpeg, width: 1025, height: 768 }) === null, "1024 piksel sınırı delindi.");
assert(parseJpegPayload({ base64: "data:image/png;base64,iVBORw0KGgo=", width: 800, height: 600 }) === null, "PNG veri adresi JPEG sayıldı.");
const padded = `/9j/${"A".repeat(2_000_000)}`;
assert(parseJpegPayload({ base64: padded, width: 1024, height: 768 }) === null, "1.5 MB üstü görsel kabul edildi.");
const mediaUrl = mediaUrlFor(jpeg, payload?.byteLength ?? 0);
assert(/^vision:\/\/jpeg\/[0-9a-f]{8}\/48$/.test(mediaUrl), "Görsel izi kısa adres olmadı.");

const row = {
  id: carId,
  brand: "BMW",
  model: "520i",
  year: 2024,
  fuel_type: "gasoline",
  transmission: "automatic",
  recommended_tire_pressure_psi: "34.0",
  engine_type: "2.0 TwinPower",
  power_hp: 184,
};
const vehicle = parseVehicleRow(row, bookingId);
assert(vehicle?.psi === 34 && vehicle.engineType === "2.0 TwinPower", "Araç teknik satırı okunmadı.");
assert(parseVehicleRow({ ...row, recommended_tire_pressure_psi: 10 }, bookingId) === null, "Aralık dışı PSI kabul edildi.");
const prompt = diagnosisPrompt(vehicle!);
assert(prompt.includes("BMW") && prompt.includes("520i") && prompt.includes("2.0 TwinPower"), "Prompt araç kimliğini taşımıyor.");
assert(prompt.includes(psiToken(34)) && prompt.includes("34 PSI"), "Prompt bu aracın lastik basıncını söylemiyor.");
assert(!prompt.includes("99 PSI"), "Prompt istemciden gelen basıncı kullandı.");

const open = selectRental([upcoming, renting, laterRenting], now, null);
assert(open.status === "ready" && open.status === "ready" && open.trip.id === otherBooking, "Aktif kiralama en son başlayan araç olmadı.");
assert(selectRental([upcoming], now, null).status === "idle", "Kiralama yokken kamera açıldı.");
assert(context && selectRental([renting], now, context).status === "ready", "Kısayoldaki kiralama bulunamadı.");
assert(context && selectRental([upcoming], now, context).status === "mismatch", "Başlamamış kiralama teşhise açıldı.");

const tire = parseVisionReport({
  light_name: "Lastik basıncı",
  urgency: "critical",
  explanation: "Lastik havası düşük.",
  immediate_action: "Hemen dur ve lastiği kontrol et.",
  needed_service_type: "tire_shop",
});
assert(tire, "Model yanıtı ayrıştırılamadı.");
const noted = withTirePressure(tire, 34);
assert(noted.immediateAction.includes("34 PSI"), "Lastik uyarısına aracın PSI değeri eklenmedi.");
assert(withTirePressure(noted, 34).immediateAction === noted.immediateAction, "PSI notu ikinci kez eklendi.");
const oil = parseVisionReport({
  light_name: "Yağ basıncı",
  urgency: "critical",
  explanation: "Motor yağı azalmış.",
  immediate_action: "Motoru durdur.",
  needed_service_type: "mechanic",
});
assert(oil && !withTirePressure(oil, 34).immediateAction.includes("34 PSI"), "Yağ uyarısına lastik basıncı karıştı.");
assert(parseVisionReport({ ...tire, urgency: "panic" }) === null, "Bilinmeyen aciliyet kabul edildi.");
const fenced = jsonFromModel("```json\n{\"light_name\":\"Akü\",\"urgency\":\"low\",\"explanation\":\"Akü zayıf.\",\"immediate_action\":\"Kontak kapat.\",\"needed_service_type\":\"mechanic\"}\n```");
assert(parseVisionReport(fenced)?.lightName === "Akü", "Çit içindeki JSON okunmadı.");
const cards = resultCards(noted);
assert(
  cards.length === 3 &&
    cards[0]?.title === "Aciliyet" &&
    cards[1]?.title === "Ne anlama geldiği" &&
    cards[2]?.title === "Hemen ne yapılması gerektiği",
  "Sonuç üç karta ayrılmadı.",
);
assert(cards[0]?.body === urgencyCopy("critical") && urgencyCopy("critical").includes("Hemen dur"), "Aciliyet metni sakin değil.");
assert(urgencyLevel("low") === "safe" && urgencyLevel("medium") === "caution" && urgencyLevel("critical") === "stop", "Aciliyet rengi kaydı.");
assert(serviceLabel("tire_shop") === "Lastikçi" && serviceLabel("tow_truck") === "Çekici", "Servis adı kaydı.");
const insert = diagnosticInsert({ userId: "20000000-0000-4000-8000-00000000000a", vehicle: vehicle!, report: noted, mediaUrl });
assert(insert?.media_kind === "image" && insert.needed_service_type === "tire_shop", "Teşhis satırı yazıma hazır değil.");
assert(diagnosticInsert({ userId: "20000000-0000-4000-8000-00000000000a", vehicle: vehicle!, report: noted, mediaUrl: "https://example.test/a.jpg" }) === null, "Uzun görsel adresi kayda girdi.");

const request = readDiagnoseRequest({
  imageBase64: jpeg,
  mimeType: "image/jpeg",
  carId,
  bookingId,
  width: 1024,
  height: 768,
  psi: 99,
});
assert(request && !("psi" in request), "İstemci basıncı istekte kaldı.");
assert(readDiagnoseRequest({ ...request, mimeType: "image/png" }) === null, "PNG modeli çağırdı.");
assert((await decodeJwtRole(bearer("authenticated"))) === "authenticated", "Oturum rolü okunmadı.");
assert((await decodeJwtRole(bearer("anon"))) === "anon", "Anonim rol ayırt edilmedi.");
assert((await decodeJwtRole("nope")) === null, "Bozuk oturum kabul edildi.");
assert((await decodeJwtRole("Bearer aaa.bbb.ccc")) === null, "İmzasız jeton kabul edildi.");

const apiKey = "test-gemini-key-not-real";
const vehicleBody = {
  id: carId,
  brand: "BMW",
  model: "520i",
  year: 2024,
  fuel_type: "gasoline",
  transmission: "automatic",
  recommended_tire_pressure_psi: 34,
  engine_type: "2.0 TwinPower",
  power_hp: 184,
};

function mockFetch(script: Array<(url: string, init?: RequestInit) => Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const next = script.shift();
    if (!next) {
      throw new Error(`beklenmeyen istek ${url}`);
    }
    return next(url, init);
  };
  return { calls, fetchImpl };
}

const success = mockFetch([
  () => jsonResponse([{ id: bookingId, car_id: carId, status: "active", payment_status: "paid", starts_at: "2020-01-01T00:00:00.000Z", ends_at: "2099-01-01T00:00:00.000Z" }]),
  () => jsonResponse([vehicleBody]),
  () =>
    jsonResponse({
      candidates: [
        {
          content: {
            parts: [
              {
                text: JSON.stringify({
                  light_name: "Lastik basıncı",
                  urgency: "critical",
                  explanation: "Lastik havası düşük.",
                  immediate_action: "Hemen dur ve lastiği kontrol et.",
                  needed_service_type: "tire_shop",
                }),
              },
            ],
          },
        },
      ],
    }),
]);
const diagnosed = await handleDiagnoseHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: { ...request, psi: 99 },
  apiKey,
  supabaseUrl: "http://127.0.0.1:54323",
  anonKey: "anon-key",
  fetchImpl: success.fetchImpl,
});
assert(diagnosed.status === 200 && !("error" in diagnosed.body), "Teşhis dönmedi.");
if ("immediate_action" in diagnosed.body) {
  assert(diagnosed.body.immediate_action.includes("34 PSI"), "Yanıt aracın 34 PSI değerini söylemedi.");
  assert(diagnosed.body.light_name === "Lastik basıncı" && diagnosed.body.urgency === "critical", "Yapılandırılmış yanıt eksik.");
  assert(diagnosed.body.needed_service_type === "tire_shop", "Servis türü kayboldu.");
}
assert(success.calls.length === 3, "Araç ve model çağrısı eksik.");
const geminiCall = success.calls[2];
assert(geminiCall && geminiCall.url.includes(`models/${GEMINI_MODEL}:generateContent`), "Model gemini-2.5-flash değil.");
assert(geminiCall.url.startsWith("https://generativelanguage.googleapis.com/"), "Model adresi beklenen yerde değil.");
const geminiHeaders = new Headers(geminiCall.init?.headers);
assert(geminiHeaders.get("x-goog-api-key") === apiKey, "Anahtar başlıkta taşınmadı.");
const geminiPayload = JSON.parse(String(geminiCall.init?.body));
assert(!JSON.stringify(geminiPayload).includes(apiKey), "Anahtar model gövdesine yazıldı.");
assert(geminiPayload.contents[0].parts[1].inlineData.mimeType === "image/jpeg", "Görsel JPEG olarak gitmedi.");
assert(geminiPayload.contents[0].parts[0].text.includes("34 PSI"), "Modele giden metin 34 PSI içermiyor.");
assert(!geminiPayload.contents[0].parts[0].text.includes("99 PSI"), "Modele istemcinin uydurduğu basınç gitti.");
assert(textFromGemini({ candidates: [{ content: { parts: [{ text: "{\"ok\":true}" }] } }] })?.includes("ok"), "Model metni çıkarılmadı.");
const shaped = geminiRequestBody("34 PSI", jpeg);
assert(shaped.generationConfig.responseMimeType === "application/json", "Model serbest metne bırakıldı.");

const leaked = mockFetch([
  () => jsonResponse([{ id: bookingId, car_id: carId, status: "active", payment_status: "paid", starts_at: "2020-01-01T00:00:00.000Z", ends_at: "2099-01-01T00:00:00.000Z" }]),
  () => jsonResponse([vehicleBody]),
  () => new Response(`rejected ${apiKey}`, { status: 400 }),
]);
const hidden = await handleDiagnoseHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: request,
  apiKey,
  supabaseUrl: "http://127.0.0.1:54323",
  anonKey: "anon-key",
  fetchImpl: leaked.fetchImpl,
});
assert(hidden.status === 502 && "error" in hidden.body && hidden.body.error === VISION_FAILED, "Model hatası sakin metne dönmedi.");
assert(!JSON.stringify(hidden.body).includes(apiKey), "Model hatası anahtarı istemciye taşıdı.");

const idleFetch = mockFetch([]);
const notReady = await handleDiagnoseHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: request,
  apiKey: "",
  supabaseUrl: "http://127.0.0.1:54323",
  anonKey: "anon-key",
  fetchImpl: idleFetch.fetchImpl,
});
assert(notReady.status === 503 && "error" in notReady.body && notReady.body.error === VISION_NOT_READY, "Anahtarsız servis modele gitti.");
assert(idleFetch.calls.length === 0, "Anahtar yokken dış istek çıktı.");

const anonymous = await handleDiagnoseHttp({
  method: "POST",
  authorization: bearer("anon"),
  body: request,
  apiKey,
  supabaseUrl: "http://127.0.0.1:54323",
  anonKey: "anon-key",
  fetchImpl: idleFetch.fetchImpl,
});
assert(anonymous.status === 401 && "error" in anonymous.body && anonymous.body.error === VISION_AUTH, "Anonim anahtar teşhis açtı.");
const wrongMethod = await handleDiagnoseHttp({
  method: "GET",
  authorization: bearer("authenticated"),
  body: request,
  apiKey,
  supabaseUrl: "http://127.0.0.1:54323",
  anonKey: "anon-key",
});
assert(wrongMethod.status === 405, "GET teşhisi çalıştırdı.");
const badPhoto = await handleDiagnoseHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: { imageBase64: "hello", mimeType: "image/jpeg", carId, bookingId, width: 800, height: 600 },
  apiKey,
  supabaseUrl: "http://127.0.0.1:54323",
  anonKey: "anon-key",
});
assert(badPhoto.status === 400 && "error" in badPhoto.body && badPhoto.body.error === VISION_IMAGE, "Bozuk fotoğraf modele gitti.");
const mismatch = mockFetch([() => jsonResponse([{ id: bookingId, car_id: otherBooking }])]);
const missingVehicle = await handleDiagnoseHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: request,
  apiKey,
  supabaseUrl: "http://127.0.0.1:54323",
  anonKey: "anon-key",
  fetchImpl: mismatch.fetchImpl,
});
assert(missingVehicle.status === 404 && "error" in missingVehicle.body && missingVehicle.body.error === VISION_VEHICLE, "Başka aracın rezervasyonu kabul edildi.");

const aborted = new AbortController();
aborted.abort();
let abortedOk = false;
try {
  await handleDiagnoseHttp({
    method: "POST",
    authorization: bearer("authenticated"),
    body: request,
    apiKey,
    supabaseUrl: "http://127.0.0.1:54323",
    anonKey: "anon-key",
    signal: aborted.signal,
    fetchImpl: idleFetch.fetchImpl,
  });
} catch (error) {
  abortedOk = error instanceof Error && error.name === "AbortError";
}
assert(abortedOk, "İptal edilen istek hata gibi döndü.");

const root = process.cwd();
function source(relative: string) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

const uiFiles = [
  "app/ai-mechanic.tsx",
  "src/features/vision/MechanicScreen.tsx",
  "src/features/vision/Viewfinder.tsx",
  "src/features/vision/ResultCards.tsx",
];
for (const file of uiFiles) {
  assert(!/#[0-9A-Fa-f]{3,8}/.test(source(file)), `${file} içine sabit renk yazıldı.`);
}
const clientFiles = [...uiFiles, "src/features/vision/api.ts", "src/features/vision/compress.ts", "src/features/vision/image.ts"];
for (const file of clientFiles) {
  const text = source(file);
  assert(!text.includes("GEMINI_API_KEY") && !text.includes("AIza") && !text.includes("generativelanguage"), `${file} gizli modeli istemciye aldı.`);
}
const mechanic = source("app/ai-mechanic.tsx");
assert(mechanic.includes("parseMechanicContext") && mechanic.includes("formatPsiValue"), "Tercüman aracı ekranda göstermiyor.");
assert(source("src/features/cars/HomeScreen.tsx").includes('"/ai-mechanic"'), "Ana sayfa tek dokunuşu kayboldu.");
assert(source("src/features/trips/TripCard.tsx").includes("MECHANIC_SHORTCUT"), "Aktif kart kısayolu kayboldu.");
const screen = source("src/features/vision/MechanicScreen.tsx");
assert(screen.includes("İsteği iptal et") && screen.includes("PulseCard") && screen.includes("compressCapture"), "Bekleme ve iptal akışı eksik.");
assert(source("src/features/vision/Viewfinder.tsx").includes("CameraView") && source("src/features/vision/Viewfinder.tsx").includes("Flaşı"), "Kadraj veya flaş yok.");
assert(source("src/features/vision/compress.ts").includes("SaveFormat.JPEG") && source("src/features/vision/compress.ts").includes("compressionPlan"), "Sıkıştırma JPEG planını kullanmıyor.");
assert(source("src/features/vision/ResultCards.tsx").includes("UrgencyBadge") && source("src/features/vision/ResultCards.tsx").includes("cachePolicy=\"memory-disk\""), "Sonuç kartı veya önbellek eksik.");
const edge = source("supabase/functions/diagnose-light/index.ts");
assert(edge.includes('Deno.env.get("GEMINI_API_KEY")') && edge.includes("handleDiagnoseHttp"), "Edge fonksiyonu anahtarı ortamdan okumuyor.");
assert(!edge.includes("AIza"), "Edge fonksiyonuna anahtar yazıldı.");
assert(source("supabase/migrations/20251229040000_security_hardening_4.sql").includes("save_own_diagnostic") && source("supabase/migrations/20251229040000_security_hardening_4.sql").includes("payment_status = 'paid'"), "Teşhis kaydı başkasının rezervasyonuna bağlanabiliyor.");
assert(source("app.json").includes("expo-camera") && source("app.json").includes("expo-image-picker"), "Kamera izni tanımsız.");
const pkg = source("package.json");
assert(pkg.includes("expo-camera") && pkg.includes("expo-image-manipulator") && pkg.includes("expo-image-picker"), "Görsel paketleri eksik.");

function readEnvFile(filePath: string) {
  const values: Record<string, string> = {};
  if (!fs.existsSync(filePath)) {
    return values;
  }
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match?.[1] && match[2] != null) {
      values[match[1].trim()] = match[2].trim();
    }
  }
  return values;
}

async function rest(url: string, anonKey: string, token: string, resource: string, method: string, body?: unknown) {
  const response = await fetch(`${url}/rest/v1/${resource}`, {
    method,
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let payload: unknown = text;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }
  return { status: response.status, body: payload };
}

const USER_A = "20000000-0000-4000-8000-00000000000a";
const USER_B = "20000000-0000-4000-8000-00000000000b";
const DIAG = "30000000-0000-4000-8000-000000000091";

async function verifyDatabase() {
  await migrateOnly();
  const runtimePath = path.join(root, ".local", "runtime.json");
  assert(fs.existsSync(runtimePath), "Yerel veritabanı çalışmıyor.");
  const env = readEnvFile(path.join(root, ".env"));
  assert(env.EXPO_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1:54321"), "Doğrulama yalnızca yerel API adresine bakar.");
  assert(env.EXPO_PUBLIC_SUPABASE_ANON_KEY, "Anon anahtarı .env içinde yok.");
  const runtime = JSON.parse(fs.readFileSync(runtimePath, "utf8")) as {
    db: pg.ClientConfig;
    tokens: { userA: string; userB: string };
  };
  assert((await decodeJwtRole(`Bearer ${runtime.tokens.userA}`)) === "authenticated", "Yerel oturum rolü authenticated değil.");
  const client = new Client(runtime.db);
  await client.connect();
  try {
    await client.query(
      `insert into auth.users (id, email) values ($1, $2), ($3, $4) on conflict (id) do nothing`,
      [USER_A, "faz9-a@drivepulse.test", USER_B, "faz9-b@drivepulse.test"],
    );
    const freeWindow = `not exists (
      select 1 from public.bookings b
      where b.car_id = c.id
        and b.status = 'active'
        and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(now() - interval '2 hours', now() + interval '14 days', '[)')
    )`;
    const freeCar = await client.query<{ id: string; brand: string; engine_type: string; recommended_tire_pressure_psi: string }>(
      `select id, brand, engine_type, recommended_tire_pressure_psi::text
       from public.cars c
       where ${freeWindow}
       order by id
       limit 1`,
    );
    const liveCar = freeCar.rows[0];
    assert(liveCar, "Teşhis provası için boş araç kalmadı.");
    const otherCar = await client.query<{ id: string }>(`select id from public.cars where id <> $1 order by id limit 1`, [liveCar.id]);
    const wrongCar = otherCar.rows[0]?.id;
    assert(wrongCar, "Karşılaştırma aracı kalmadı.");
    await client.query("delete from public.ai_diagnostics where id = $1", [DIAG]);
    await client.query("delete from public.bookings where pnr in ('DP-F9RENT', 'DP-F9OTHER')");
    const inserted = await client.query<{ id: string; pnr: string }>(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status, payment_status, pnr)
       values
         ($1, $2, now() - interval '1 hour', now() + interval '1 day', 2200, 'active', 'paid', 'DP-F9RENT'),
         ($3, $2, now() + interval '10 days', now() + interval '12 days', 1800, 'active', 'paid', 'DP-F9OTHER')
       returning id, pnr`,
      [USER_A, liveCar.id, USER_B],
    );
    const own = inserted.rows.find((item) => item.pnr === "DP-F9RENT");
    const foreign = inserted.rows.find((item) => item.pnr === "DP-F9OTHER");
    assert(own && foreign, "Prova kiralamaları yazılamadı.");
    const liveVehicle = parseVehicleRow(
      {
        id: liveCar.id,
        brand: liveCar.brand,
        model: "Clio",
        year: 2024,
        fuel_type: "gasoline",
        transmission: "manual",
        recommended_tire_pressure_psi: liveCar.recommended_tire_pressure_psi,
        engine_type: liveCar.engine_type,
        power_hp: 90,
      },
      own.id,
    );
    assert(liveVehicle, "Canlı araç satırı teknik veriye dönmedi.");
    assert(diagnosisPrompt(liveVehicle).includes(`${Number(liveCar.recommended_tire_pressure_psi)} PSI`), "Canlı prompt PSI değerini kaçırdı.");
    assert(diagnosisPrompt(liveVehicle).includes(liveCar.engine_type), "Canlı prompt motor tipini kaçırdı.");

    const url = env.EXPO_PUBLIC_SUPABASE_URL;
    const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
    const saved = diagnosticInsert({
      userId: USER_A,
      vehicle: { ...liveVehicle, model: liveVehicle.model },
      report: noted,
      mediaUrl,
    });
    assert(saved, "Canlı kayıt satırı kurulamadı.");
    const directInsert = await rest(url, anonKey, runtime.tokens.userA, "ai_diagnostics", "POST", { ...saved, id: DIAG, car_id: liveCar.id, booking_id: own.id });
    assert(directInsert.status === 401 || directInsert.status === 403, `REST teşhis yazması açık kaldı: ${directInsert.status}`);
    const ownInsert = await rest(url, anonKey, runtime.tokens.userA, "rpc/save_own_diagnostic", "POST", {
      p_car_id: liveCar.id,
      p_booking_id: own.id,
      p_media_kind: saved.media_kind,
      p_media_url: saved.media_url,
      p_light_name: saved.light_name,
      p_urgency: saved.urgency,
      p_explanation: saved.explanation,
      p_immediate_action: saved.immediate_action,
      p_needed_service_type: saved.needed_service_type,
    });
    assert(ownInsert.status === 200 && typeof ownInsert.body === "string", `Kendi teşhisi yazılamadı: ${ownInsert.status} ${JSON.stringify(ownInsert.body)}`);
    const savedId = ownInsert.body;
    const stolenBooking = await rest(url, anonKey, runtime.tokens.userA, "rpc/save_own_diagnostic", "POST", {
      p_car_id: liveCar.id,
      p_booking_id: foreign.id,
      p_media_kind: saved.media_kind,
      p_media_url: saved.media_url,
      p_light_name: saved.light_name,
      p_urgency: saved.urgency,
      p_explanation: saved.explanation,
      p_immediate_action: saved.immediate_action,
      p_needed_service_type: saved.needed_service_type,
    });
    assert(stolenBooking.status >= 400, "Başka kullanıcının rezervasyonuna teşhis bağlandı.");
    const wrongVehicle = await rest(url, anonKey, runtime.tokens.userA, "rpc/save_own_diagnostic", "POST", {
      p_car_id: wrongCar,
      p_booking_id: own.id,
      p_media_kind: saved.media_kind,
      p_media_url: saved.media_url,
      p_light_name: saved.light_name,
      p_urgency: saved.urgency,
      p_explanation: saved.explanation,
      p_immediate_action: saved.immediate_action,
      p_needed_service_type: saved.needed_service_type,
    });
    assert(wrongVehicle.status >= 400, "Rezervasyondaki araçtan farklı araca teşhis bağlandı.");
    const impersonation = await rest(url, anonKey, runtime.tokens.userB, "rpc/save_own_diagnostic", "POST", {
      p_car_id: liveCar.id,
      p_booking_id: own.id,
      p_media_kind: saved.media_kind,
      p_media_url: saved.media_url,
      p_light_name: saved.light_name,
      p_urgency: saved.urgency,
      p_explanation: saved.explanation,
      p_immediate_action: saved.immediate_action,
      p_needed_service_type: saved.needed_service_type,
    });
    assert(impersonation.status >= 400, "Başka kullanıcı adına teşhis yazıldı.");
    const hidden = await rest(url, anonKey, runtime.tokens.userB, `ai_diagnostics?select=id&id=eq.${savedId}`, "GET");
    assert(hidden.status === 200 && Array.isArray(hidden.body) && hidden.body.length === 0, "Başka kullanıcı teşhis kaydını gördü.");

    const gateway = await fetch(`${url}/functions/v1/diagnose-light`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${runtime.tokens.userA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ imageBase64: "not-a-photo", mimeType: "image/jpeg", carId: liveCar.id, bookingId: own.id, width: 800, height: 600 }),
    });
    const gatewayBody = (await gateway.json()) as { error?: string };
    assert(gateway.status === 400 && gatewayBody.error === VISION_IMAGE, `Yerel teşhis kapısı bozuk fotoğrafı reddetmedi: ${gateway.status}`);
    const gatewayAnon = await fetch(`${url}/functions/v1/diagnose-light`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: jpeg, mimeType: "image/jpeg", carId: liveCar.id, bookingId: own.id, width: 800, height: 600 }),
    });
    assert(gatewayAnon.status === 401, "Anonim anahtar yerel teşhis kapısını açtı.");
  } finally {
    await client.query(
      `delete from public.ai_diagnostics
       where booking_id in (select id from public.bookings where pnr in ('DP-F9RENT', 'DP-F9OTHER'))`,
    ).catch(() => {});
    await client.query("delete from public.ai_diagnostics where id = $1", [DIAG]).catch(() => {});
    await client.query("delete from public.bookings where pnr in ('DP-F9RENT', 'DP-F9OTHER')").catch(() => {});
    await client.end();
  }
}

verifyDatabase()
  .then(() => {
    console.log("PASS faz 9 gösterge ikaz ışığı");
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
