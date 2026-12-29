import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { register } from "node:module";

import pg from "pg";

register("./ts-resolve-hook.mjs", import.meta.url);

const { jwtSecret } = await import("./jwt-secret.mjs");
process.env.JWT_SECRET = jwtSecret;

const { migrateOnly } = await import("./local-db.mjs");
const { AUDIO_AUTH, AUDIO_CLIP, AUDIO_FAILED, AUDIO_NOT_READY, AUDIO_VEHICLE } = await import("../src/features/audio/errors.ts");
const {
  AUDIO_MAX_ACCEPTED_MS,
  AUDIO_MAX_BYTES,
  AUDIO_MAX_MS,
  AUDIO_MIN_BYTES,
  AUDIO_MIN_MS,
  canonicalMime,
  hasAudioSignature,
  mediaUrlFor,
  mimeFromUri,
  parseAudioDraft,
  parseAudioPayload,
} = await import("../src/features/audio/clip.ts");
const { levelFromMeter, pushWave, recordClock, WAVE_BAR_COUNT } = await import("../src/features/audio/waveform.ts");
const { acousticPrompt } = await import("../src/features/audio/prompt.ts");
const { diagnosticInsert, jsonFromModel, parseAcousticReport, probabilitySentence, resultCards, safetyCopy, storedExplanation } = await import(
  "../src/features/audio/report.ts"
);
const { GEMINI_MODEL, decodeJwtRole, geminiAudioBody, handleDiagnoseHttp, readSoundRequest } = await import("../src/features/audio/engine.ts");
const { parseVehicleRow } = await import("../src/features/vision/vehicle.ts");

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

function sample(kind: "m4a" | "wav" | "webm", size = 12_000) {
  const bytes = Buffer.alloc(size, 0x61);
  if (kind === "wav") {
    bytes.write("RIFF", 0);
    bytes.write("WAVE", 8);
  } else if (kind === "webm") {
    bytes[0] = 0x1a;
    bytes[1] = 0x45;
    bytes[2] = 0xdf;
    bytes[3] = 0xa3;
  } else {
    bytes.write("ftyp", 4);
  }
  return bytes.toString("base64");
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const carId = "10000000-0000-4000-8000-000000000099";
const bookingId = "10000000-0000-4000-8000-000000000098";
const otherBooking = "10000000-0000-4000-8000-000000000097";
const m4a = sample("m4a");
const wav = sample("wav");
const webm = sample("webm");

assert(AUDIO_MIN_MS === 10_000 && AUDIO_MAX_MS === 15_000 && AUDIO_MAX_ACCEPTED_MS === 16_000, "Sayaç aralığı 10-15 saniye değil.");
assert(AUDIO_MAX_BYTES === 1_500_000 && AUDIO_MIN_BYTES === 4_096, "Ses boyutu sınırı kaydı.");
assert(canonicalMime("audio/m4a") === "audio/mp4" && canonicalMime("audio/x-wav") === "audio/wav", "Ses türü normalize edilmedi.");
assert(canonicalMime("audio/mpeg") === null, "MP3 teşhise girdi.");
assert(mimeFromUri("file:///tmp/engine.m4a") === "audio/mp4" && mimeFromUri("blob:http://localhost/a") === null, "Dosya uzantısı okunmadı.");
assert(hasAudioSignature("audio/mp4", m4a) && hasAudioSignature("audio/wav", wav) && hasAudioSignature("audio/webm", webm), "Ses imzası tanınmadı.");
assert(parseAudioDraft({ uri: "file:///engine.m4a", mimeType: "audio/m4a", durationMs: 12_000 })?.mimeType === "audio/mp4", "12 saniyelik kayıt kabul edilmedi.");
assert(parseAudioDraft({ uri: "file:///engine.m4a", mimeType: "audio/mp4", durationMs: 9_999 }) === null, "10 saniyeden kısa kayıt kabul edildi.");
assert(parseAudioDraft({ uri: "file:///engine.m4a", mimeType: "audio/mp4", durationMs: 16_001 }) === null, "16 saniyeyi aşan kayıt kabul edildi.");
const payload = parseAudioPayload({ base64: m4a, mimeType: "audio/mp4", durationMs: 10_000 });
assert(payload?.byteLength === 12_000 && payload.mimeType === "audio/mp4", "M4A yükü ölçülmedi.");
assert(parseAudioPayload({ base64: wav, mimeType: "audio/wav", durationMs: 15_000 })?.mimeType === "audio/wav", "WAV yükü kabul edilmedi.");
assert(parseAudioPayload({ base64: webm, mimeType: "audio/webm", durationMs: 11_000 })?.mimeType === "audio/webm", "Web kaydı kabul edilmedi.");
assert(parseAudioPayload({ base64: m4a, mimeType: "audio/wav", durationMs: 12_000 }) === null, "M4A dosyası WAV sayıldı.");
assert(parseAudioPayload({ base64: sample("m4a", 3_000), mimeType: "audio/mp4", durationMs: 12_000 }) === null, "Çok küçük ses kabul edildi.");
assert(parseAudioPayload({ base64: sample("m4a", AUDIO_MAX_BYTES + 1), mimeType: "audio/mp4", durationMs: 12_000 }) === null, "1.5 MB üstü ses kabul edildi.");
const mediaUrl = mediaUrlFor(m4a, payload?.byteLength ?? 0, "audio/mp4");
assert(/^audio:\/\/m4a\/[0-9a-f]{8}\/12000$/.test(mediaUrl), "Ses izi kısa adres olmadı.");

const early = recordClock(2_400);
const ready = recordClock(10_000);
const done = recordClock(15_000);
assert(early.canSend === false && early.shouldStop === false && early.label === "00:02" && early.hint.includes("8 sn"), "Erken sayaç gönderime izin verdi.");
assert(ready.canSend === true && ready.shouldStop === false && ready.label === "00:10" && ready.hint.includes("5 sn"), "10. saniyede gönderim açılmadı.");
assert(done.shouldStop === true && done.label === "00:15" && done.progress === 1, "15. saniyede kayıt durmadı.");
assert(recordClock(Number.NaN).label === "00:00", "Bozuk sayaç ilerledi.");
assert(levelFromMeter(null) === 0.12 && levelFromMeter(-48) === 0.12 && levelFromMeter(-6) === 1, "Ses seviyesi dalgaya dönmedi.");
assert(pushWave([], 0.4).length === WAVE_BAR_COUNT && pushWave(pushWave([], 0.4), 0.9).at(-1) === 0.9, "Dalga çubuğu eksik.");

const row = {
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
const vehicle = parseVehicleRow(row, bookingId);
assert(vehicle, "Araç satırı okunmadı.");
const prompt = acousticPrompt(vehicle);
assert(prompt.includes("BMW") && prompt.includes("2.0 TwinPower") && prompt.includes("Benzin"), "Prompt yakıt ve motor tipini taşımıyor.");
assert(prompt.includes("ıslık sesi") && prompt.includes("metalik sürtünme") && prompt.includes("kayış cıyaklaması") && prompt.includes("düzensiz rölanti"), "Prompt ses karakterlerini saymıyor.");
assert(prompt.includes("Elektrikli araçta kayış arama"), "Prompt yakıt tipine göre ayırt etmiyor.");
assert(!prompt.includes("PSI"), "Ses istemi lastik basıncına kaydı.");
const electric = parseVehicleRow({ ...row, fuel_type: "electric", engine_type: "Elektrik motoru" }, bookingId);
assert(electric && acousticPrompt(electric).includes("Elektrik") && acousticPrompt(electric).includes("Elektrik motoru"), "Elektrikli araç promptu motoru kaçırdı.");

const belt = parseAcousticReport({
  sound_name: "Kayış cıyaklaması",
  urgency: "medium",
  explanation: "Rölantide kayıştan cıyaklama geliyor.",
  immediate_action: "Bugün servise uğra.",
  needed_service_type: "mechanic",
  can_continue: true,
  findings: [
    { source: "Serpantin kayışı", probability: 70 },
    { source: "Gergi rulmanı", probability: 30 },
  ],
});
assert(belt?.canContinue === true && belt.findings[0]?.probability === 70, "Olasılık yüzdesi kayboldu.");
assert(belt.immediateAction.includes("devam"), "Orta aciliyette sürüş uyarısı yok.");
assert(storedExplanation(belt).includes("yüzde 70") && storedExplanation(belt).includes("yüzde 30"), "Kayıt metni olasılıkları taşımıyor.");
const scaled = parseAcousticReport({
  sound_name: "Islık",
  urgency: "low",
  explanation: "Hafif bir ıslık var.",
  immediate_action: "Yola devam et.",
  needed_service_type: "mechanic",
  can_continue: true,
  findings: [
    { source: "Hava kaçağı", probability: 80 },
    { source: "Gergi", probability: 40 },
  ],
});
assert(scaled && scaled.findings.reduce((sum, item) => sum + item.probability, 0) === 100, "Olasılıklar yüze tamamlanmadı.");
const stop = parseAcousticReport({
  sound_name: "Metalik sürtünme",
  urgency: "critical",
  explanation: "Metal metale sürtüyor.",
  immediate_action: "Motoru durdur.",
  needed_service_type: "tow_truck",
  can_continue: true,
  findings: [
    { source: "Fren balatası", probability: 60 },
    { source: "Rulman", probability: 40 },
  ],
});
assert(stop?.canContinue === false && safetyCopy("critical").includes("devam etme"), "Kritik seste sürüşe devam izni kaldı.");
const rawBelt = {
  sound_name: "Kayış cıyaklaması",
  urgency: "medium" as const,
  explanation: "Rölantide kayıştan cıyaklama geliyor.",
  immediate_action: "Bugün servise uğra.",
  needed_service_type: "mechanic" as const,
  can_continue: true,
  findings: [
    { source: "Serpantin kayışı", probability: 70 },
    { source: "Gergi rulmanı", probability: 30 },
  ],
};
assert(parseAcousticReport({ ...rawBelt, findings: [{ source: "Kayış", probability: 100 }] }) === null, "Tek kaynaklı rapor kabul edildi.");
assert(
  parseAcousticReport({
    ...rawBelt,
    findings: [
      { source: "Kayış", probability: 50 },
      { source: "kayış", probability: 50 },
    ],
  }) === null,
  "Aynı kaynak iki kez sayıldı.",
);
const fenced = jsonFromModel(
  '```json\n{"sound_name":"Düzensiz rölanti","urgency":"low","explanation":"Rolanti dalgalı.","immediate_action":"Yola devam et.","needed_service_type":"mechanic","can_continue":true,"findings":[{"source":"Rolanti","probability":55},{"source":"Buji","probability":45}]}\n```',
);
assert(parseAcousticReport(fenced)?.soundName === "Düzensiz rölanti", "Çit içindeki ses raporu okunmadı.");
const cards = resultCards(belt);
assert(
  cards.length === 3 &&
    cards[0]?.title === "Aciliyet" &&
    cards[1]?.title === "Ne anlama geldiği" &&
    cards[2]?.title === "Hemen ne yapılması gerektiği",
  "Ses sonucu üç karta ayrılmadı.",
);
assert(cards[0]?.body === safetyCopy("medium") && probabilitySentence(belt.findings).includes("yüzde 70"), "Aciliyet veya olasılık cümlesi eksik.");
const insert = diagnosticInsert({ userId: "20000000-0000-4000-8000-00000000000a", vehicle, report: belt, clip: payload! });
assert(insert?.media_kind === "audio" && insert.light_name === "Kayış cıyaklaması" && insert.explanation.includes("yüzde 70"), "Ses teşhisi yazıma hazır değil.");

const request = readSoundRequest({
  audioBase64: m4a,
  mimeType: "audio/mp4",
  durationMs: 12_000,
  carId,
  bookingId,
  psi: 99,
});
assert(request && !("psi" in request), "İstemci basıncı ses isteğinde kaldı.");
assert(readSoundRequest({ audioBase64: "hello", mimeType: "audio/mp4", durationMs: 12_000, carId, bookingId }) === null, "Bozuk ses modele gitti.");
assert((await decodeJwtRole(bearer("authenticated"))) === "authenticated", "Oturum rolü okunmadı.");

const apiKey = "test-gemini-key-not-real";
const vehicleBody = row;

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

const modelText = JSON.stringify({
  sound_name: "Kayış cıyaklaması",
  urgency: "medium",
  explanation: "Rölantide kayıştan cıyaklama geliyor.",
  immediate_action: "Bugün servise uğra.",
  needed_service_type: "mechanic",
  can_continue: true,
  findings: [
    { source: "Serpantin kayışı", probability: 70 },
    { source: "Gergi rulmanı", probability: 30 },
  ],
});
const success = mockFetch([
  () => jsonResponse([{ id: bookingId, car_id: carId, status: "active", payment_status: "paid", starts_at: "2020-01-01T00:00:00.000Z", ends_at: "2099-01-01T00:00:00.000Z" }]),
  () => jsonResponse([vehicleBody]),
  () => jsonResponse({ candidates: [{ content: { parts: [{ text: modelText }] } }] }),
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
assert(diagnosed.status === 200 && !("error" in diagnosed.body), "Ses teşhisi dönmedi.");
if ("findings" in diagnosed.body) {
  assert(diagnosed.body.sound_name === "Kayış cıyaklaması" && diagnosed.body.can_continue === true, "Yapılandırılmış ses yanıtı eksik.");
  assert(diagnosed.body.findings[0]?.probability === 70, "Yanıt olasılık yüzdesini taşımıyor.");
  assert(diagnosed.body.immediate_action.includes("devam"), "Yanıt sürüş kararını söylemiyor.");
}
assert(success.calls.length === 3, "Araç ve model çağrısı eksik.");
const geminiCall = success.calls[2];
assert(geminiCall && geminiCall.url.includes(`models/${GEMINI_MODEL}:generateContent`), "Model gemini-2.5-flash değil.");
const geminiHeaders = new Headers(geminiCall?.init?.headers);
assert(geminiHeaders.get("x-goog-api-key") === apiKey, "Anahtar başlıkta taşınmadı.");
const geminiPayload = JSON.parse(String(geminiCall?.init?.body));
assert(!JSON.stringify(geminiPayload).includes(apiKey), "Anahtar model gövdesine yazıldı.");
assert(geminiPayload.contents[0].parts[1].inlineData.mimeType === "audio/mp4", "Ses M4A olarak gitmedi.");
assert(geminiPayload.contents[0].parts[0].text.includes("Benzin") && geminiPayload.contents[0].parts[0].text.includes("2.0 TwinPower"), "Modele yakıt ve motor gitmedi.");
assert(!geminiPayload.contents[0].parts[0].text.includes("99"), "Modele istemcinin uydurduğu basınç gitti.");
assert(geminiAudioBody("Benzin", m4a, "audio/mp4").generationConfig.responseMimeType === "application/json", "Model serbest metne bırakıldı.");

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
assert(hidden.status === 502 && "error" in hidden.body && hidden.body.error === AUDIO_FAILED, "Model hatası sakin metne dönmedi.");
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
assert(notReady.status === 503 && "error" in notReady.body && notReady.body.error === AUDIO_NOT_READY, "Anahtarsız servis modele gitti.");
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
assert(anonymous.status === 401 && "error" in anonymous.body && anonymous.body.error === AUDIO_AUTH, "Anonim anahtar ses teşhisini açtı.");
const badClip = await handleDiagnoseHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: { audioBase64: "not-audio", mimeType: "audio/mp4", durationMs: 12_000, carId, bookingId },
  apiKey,
  supabaseUrl: "http://127.0.0.1:54323",
  anonKey: "anon-key",
});
assert(badClip.status === 400 && "error" in badClip.body && badClip.body.error === AUDIO_CLIP, "Bozuk ses modele gitti.");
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
assert(missingVehicle.status === 404 && "error" in missingVehicle.body && missingVehicle.body.error === AUDIO_VEHICLE, "Başka aracın rezervasyonu kabul edildi.");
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
assert(abortedOk, "İptal edilen ses isteği hata gibi döndü.");

const root = process.cwd();
function source(relative: string) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

const uiFiles = ["src/features/audio/Studio.tsx", "src/features/audio/SoundCards.tsx", "src/features/vision/MechanicScreen.tsx"];
for (const file of uiFiles) {
  assert(!/#[0-9A-Fa-f]{3,8}/.test(source(file)), `${file} içine sabit renk yazıldı.`);
}
const clientFiles = [...uiFiles, "src/features/audio/api.ts", "src/features/audio/prepare.ts", "src/features/audio/clip.ts"];
for (const file of clientFiles) {
  const text = source(file);
  assert(!text.includes("GEMINI_API_KEY") && !text.includes("AIza") && !text.includes("generativelanguage"), `${file} gizli modeli istemciye aldı.`);
}
const studio = source("src/features/audio/Studio.tsx");
assert(studio.includes("expo-av") && studio.includes("isMeteringEnabled") && studio.includes("Kaydı başlat"), "Ses stüdyosu veya dalga eksik.");
assert(source("src/features/audio/prepare.ts").includes("AUDIO_MAX_BYTES") && source("src/features/audio/prepare.ts").includes("readAsStringAsync"), "Ses boyutu okunmadan gönderiliyor.");
assert(source("src/features/vision/MechanicScreen.tsx").includes("Motor sesi") && source("src/features/vision/MechanicScreen.tsx").includes("İsteği iptal et"), "Tercüman ses modunu veya iptali kaybetti.");
const reportSource = source("src/features/audio/report.ts");
assert(
  reportSource.includes("Aciliyet") && reportSource.includes("Ne anlama geldiği") && reportSource.includes("Hemen ne yapılması gerektiği"),
  "Ses sonucu üç kart değil.",
);
assert(source("src/features/audio/SoundCards.tsx").includes("resultCards") && source("src/features/audio/SoundCards.tsx").includes("yüzde"), "Olasılık çubukları eksik.");
const edge = source("supabase/functions/diagnose-sound/index.ts");
assert(edge.includes('Deno.env.get("GEMINI_API_KEY")') && edge.includes("handleDiagnoseHttp"), "Ses fonksiyonu anahtarı ortamdan okumuyor.");
assert(!edge.includes("AIza"), "Ses fonksiyonuna anahtar yazıldı.");
assert(source("scripts/gateway.mjs").includes("/functions/v1/diagnose-sound"), "Yerel kapı ses teşhisini iletmiyor.");
assert(source("app.json").includes("expo-av") && source("app.json").includes("Motor sesini kaydedebilmek için mikrofona erişim gerekir."), "Mikrofon izni tanımsız.");
assert(source("package.json").includes("expo-av") && source("package.json").includes("expo-file-system"), "Ses paketleri eksik.");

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
const DIAG = "30000000-0000-4000-8000-000000000092";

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
  const client = new Client(runtime.db);
  await client.connect();
  try {
    await client.query(`insert into auth.users (id, email) values ($1, $2), ($3, $4) on conflict (id) do nothing`, [
      USER_A,
      "faz10-a@drivepulse.test",
      USER_B,
      "faz10-b@drivepulse.test",
    ]);
    const freeWindow = `not exists (
      select 1 from public.bookings b
      where b.car_id = c.id
        and b.status = 'active'
        and tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(now() - interval '2 hours', now() + interval '14 days', '[)')
    )`;
    const freeCar = await client.query<{ id: string; engine_type: string; fuel_type: string }>(
      `select id, engine_type, fuel_type from public.cars c where ${freeWindow} order by id limit 1`,
    );
    const liveCar = freeCar.rows[0];
    assert(liveCar, "Ses teşhisi provası için boş araç kalmadı.");
    await client.query("delete from public.ai_diagnostics where id = $1", [DIAG]);
    await client.query("delete from public.bookings where pnr in ('DP-F10RENT', 'DP-F10OTHER')");
    const inserted = await client.query<{ id: string; pnr: string }>(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status, payment_status, pnr)
       values
         ($1, $2, now() - interval '1 hour', now() + interval '1 day', 2200, 'active', 'paid', 'DP-F10RENT'),
         ($3, $2, now() + interval '10 days', now() + interval '12 days', 1800, 'active', 'paid', 'DP-F10OTHER')
       returning id, pnr`,
      [USER_A, liveCar.id, USER_B],
    );
    const own = inserted.rows.find((item) => item.pnr === "DP-F10RENT");
    const foreign = inserted.rows.find((item) => item.pnr === "DP-F10OTHER");
    assert(own && foreign, "Prova kiralamaları yazılamadı.");
    const liveVehicle = parseVehicleRow(
      {
        id: liveCar.id,
        brand: "Renault",
        model: "Clio",
        year: 2024,
        fuel_type: liveCar.fuel_type,
        transmission: "manual",
        recommended_tire_pressure_psi: 34,
        engine_type: liveCar.engine_type,
        power_hp: 90,
      },
      own.id,
    );
    assert(liveVehicle, "Canlı araç satırı okunmadı.");
    assert(acousticPrompt(liveVehicle).includes(liveCar.engine_type), "Canlı prompt motor tipini kaçırdı.");
    const saved = diagnosticInsert({ userId: USER_A, vehicle: liveVehicle, report: belt, clip: payload! });
    assert(saved, "Canlı ses kaydı kurulamadı.");
    const url = env.EXPO_PUBLIC_SUPABASE_URL;
    const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
    const directInsert = await rest(url, anonKey, runtime.tokens.userA, "ai_diagnostics", "POST", {
      ...saved,
      id: DIAG,
      car_id: liveCar.id,
      booking_id: own.id,
    });
    assert(directInsert.status === 401 || directInsert.status === 403, `REST ses teşhisi yazması açık kaldı: ${directInsert.status}`);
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
    assert(ownInsert.status === 200 && typeof ownInsert.body === "string", `Kendi ses teşhisi yazılamadı: ${ownInsert.status} ${JSON.stringify(ownInsert.body)}`);
    const savedId = ownInsert.body;
    const stolen = await rest(url, anonKey, runtime.tokens.userA, "rpc/save_own_diagnostic", "POST", {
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
    assert(stolen.status >= 400, "Başka kullanıcının rezervasyonuna ses teşhisi bağlandı.");
    const hiddenRow = await rest(url, anonKey, runtime.tokens.userB, `ai_diagnostics?select=id&id=eq.${savedId}`, "GET");
    assert(hiddenRow.status === 200 && Array.isArray(hiddenRow.body) && hiddenRow.body.length === 0, "Başka kullanıcı ses kaydını gördü.");
    const gateway = await fetch(`${url}/functions/v1/diagnose-sound`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${runtime.tokens.userA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ audioBase64: "not-a-clip", mimeType: "audio/mp4", durationMs: 12_000, carId: liveCar.id, bookingId: own.id }),
    });
    const gatewayBody = (await gateway.json()) as { error?: string };
    assert(gateway.status === 400 && gatewayBody.error === AUDIO_CLIP, `Yerel ses kapısı bozuk kaydı reddetmedi: ${gateway.status} ${gatewayBody.error ?? ""}`);
    const gatewayAnon = await fetch(`${url}/functions/v1/diagnose-sound`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ audioBase64: m4a, mimeType: "audio/mp4", durationMs: 12_000, carId: liveCar.id, bookingId: own.id }),
    });
    assert(gatewayAnon.status === 401, "Anonim anahtar yerel ses kapısını açtı.");
  } finally {
    await client.query(
      `delete from public.ai_diagnostics
       where booking_id in (select id from public.bookings where pnr in ('DP-F10RENT', 'DP-F10OTHER'))`,
    ).catch(() => {});
    await client.query("delete from public.ai_diagnostics where id = $1", [DIAG]).catch(() => {});
    await client.query("delete from public.bookings where pnr in ('DP-F10RENT', 'DP-F10OTHER')").catch(() => {});
    await client.end();
  }
}

verifyDatabase()
  .then(() => {
    console.log("PASS faz 10 motor sesi");
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
