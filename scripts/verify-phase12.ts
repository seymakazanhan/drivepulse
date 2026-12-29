import fs from "node:fs";
import { register } from "node:module";
import path from "node:path";
import zlib from "node:zlib";

import pg from "pg";

register("./ts-resolve-hook.mjs", import.meta.url);

for (const line of fs.readFileSync(path.join(process.cwd(), ".env"), "utf8").split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match?.[1] && process.env[match[1].trim()] == null) {
    process.env[match[1].trim()] = match[2]?.trim() ?? "";
  }
}

const { migrateOnly } = await import("./local-db.mjs");
const { filterCars, PRICE_CEILING, PRICE_FLOOR } = await import("../src/features/cars/filter.ts");
const { safeNext, nextTarget } = await import("../src/features/auth/redirect.ts");
const { adminBase, adminHref } = await import("../src/features/admin/path.ts");
const { parseBulkCsv, BULK_CSV_SAMPLE } = await import("../src/features/listings/csv.ts");
const { diagnosticBrief, supportRow, SUPPORT_BODY_MAX } = await import("../src/features/support/brief.ts");
const { FAQ, FAQ_TOPICS, faqByTopic } = await import("../src/features/support/faq.ts");
const { SUPPORT_CALL_ERROR, supportFailure, SUPPORT_AUTH, SUPPORT_SEND_ERROR } = await import("../src/features/support/errors.ts");
const { parseDiagnosticId } = await import("../src/features/support/params.ts");
const { openRoadsideCall, ROAD_ASSIST_E164, ROAD_ASSIST_LABEL, ROAD_ASSIST_TEL, telUrl } = await import("../src/features/support/phone.ts");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const USER_A = "20000000-0000-4000-8000-00000000000a";
const USER_B = "20000000-0000-4000-8000-00000000000b";
const DIAG_A = "30000000-0000-4000-8000-0000000000c1";
const DIAG_B = "30000000-0000-4000-8000-0000000000c2";

const createdAt = new Date("2026-12-17T06:00:00.000Z");
const report = {
  id: DIAG_A,
  createdAt,
  mediaKind: "image",
  lightName: "Lastik basıncı",
  urgency: "medium",
  explanation: "Ön lastikler düşük.",
  immediateAction: "Havayı kontrol et.",
  serviceType: "gas_station",
  brand: "BMW",
  model: "320",
};

assert(telUrl("112") == null && telUrl("08504551212") == null, "Kısa numara arama adresine döndü.");
assert(telUrl(ROAD_ASSIST_E164) === "tel:+908504551212", "Yol yardım hattı tel: adresine dönmedi.");
assert(ROAD_ASSIST_TEL === "tel:+908504551212" && ROAD_ASSIST_LABEL === "0850 455 12 12", "Hattın görünen numarası kaydı.");
assert(SUPPORT_CALL_ERROR.includes(ROAD_ASSIST_LABEL), "Arama hatası numarayı söylemiyor.");

let dialed = "";
assert(await openRoadsideCall(async (url) => {
  dialed = url;
}), "Sağlam arama başarısız sayıldı.");
assert(dialed === ROAD_ASSIST_TEL, "Arama tel: adresini açmadı.");
assert(await openRoadsideCall(async () => {
  throw new Error("no dialer");
}) === false, "Açılamayan arama başarılı sayıldı.");

assert(FAQ_TOPICS.map((topic) => topic.id).join() === "rental,insurance,translator", "SSS başlıkları eksik.");
const ids = new Set();
for (const topic of FAQ_TOPICS) {
  const items = faqByTopic(topic.id);
  assert(items.length >= 2, `${topic.title} akordeonu boş.`);
  for (const item of items) {
    assert(!ids.has(item.id), "SSS kimliği tekrar ediyor.");
    ids.add(item.id);
    assert(item.question.endsWith("?"), "SSS sorusu soru değil.");
    assert(item.answer.length > 40 && !item.answer.includes("PGRST") && !item.answer.includes("#"), "SSS yanıtı sade değil.");
  }
}
assert(FAQ.length === ids.size, "SSS listesi konu dağılımıyla uyuşmuyor.");
assert(FAQ.some((item) => item.answer.includes("AI Arıza Tercümanı")), "Tercüman rehberi eksik.");
assert(FAQ.some((item) => item.answer.includes("Hasar muafiyeti")), "Kasko rehberi eksik.");
assert(FAQ.some((item) => item.answer.includes("PNR")), "Kiralama rehberi eksik.");

const brief = diagnosticBrief(report);
assert(brief?.includes("Aciliyet: Dikkat") && brief.includes("BMW 320") && brief.includes("Önerilen yer: Akaryakıt"), "Teşhis özeti eksik.");
assert(brief?.startsWith("DrivePulse teşhis raporu") && !brief.includes("media_url"), "Özet ham kaydı taşıyor.");
const long = diagnosticBrief({ ...report, explanation: "a".repeat(4000) });
assert(long != null && long.length === SUPPORT_BODY_MAX && long.endsWith("…"), "Uzun özet sınırda kesilmedi.");
assert(diagnosticBrief({ ...report, urgency: "panic" }) == null, "Bozuk aciliyet özete girdi.");
assert(diagnosticBrief({ ...report, createdAt: new Date("nope") }) == null, "Bozuk zaman özete girdi.");

const row = supportRow(USER_A, report);
assert(row?.user_id === USER_A && row.diagnostic_id === DIAG_A && row.body === brief, "Destek satırı özete bağlanmadı.");
assert(supportRow("not-a-user", report) == null, "Geçersiz kullanıcı destek satırı açtı.");
assert(parseDiagnosticId(DIAG_A) === DIAG_A && parseDiagnosticId(["nope"]) == null && parseDiagnosticId(undefined) == null, "Teşhis kimliği doğrulanmadı.");
assert(supportFailure({ code: "42501" }, SUPPORT_SEND_ERROR) === SUPPORT_AUTH, "RLS hatası kullanıcıyı suçluyor.");
assert(safeNext("/support") === "/support" && nextTarget("/support").pathname === "/support", "Destek dönüş yolu kapandı.");
assert(safeNext("/checkout") === "/checkout" && safeNext("/confirmation") === "/confirmation" && safeNext(adminBase()) === adminBase(), "Ödeme veya yönetim dönüş yolu kapandı.");
assert(safeNext("/admin") === "/" && safeNext("/admin/listings") === "/", "Eski yönetim yolu hâlâ açık.");
assert(adminHref("listings") === `${adminBase()}/listings`, "Yönetim alt yolu ortam değerinden üretilmedi.");
assert(safeNext("/security") === "/security" && safeNext("/identity") === "/identity", "Güvenlik veya kimlik dönüş yolu kapandı.");
assert(safeNext("/support?x=1") === "/", "Sorgulu destek yolu içeri alındı.");

const sameCar = { id: "1", brand: "BMW", model: "320", category: "luxury", dailyPrice: 3000, transmission: "automatic", fuelType: "gasoline" };
const kept = filterCars([sameCar], {
  category: "all",
  query: "bmw",
  minPrice: PRICE_FLOOR,
  maxPrice: PRICE_CEILING,
  transmission: "all",
  fuel: "all",
});
assert(kept[0] === sameCar, "Liste süzgeci kartın kimliğini kopyaladı.");

const root = process.cwd();
function source(relative) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

function readPng(relative) {
  const buffer = fs.readFileSync(path.join(root, relative));
  assert(buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), `${relative} PNG değil.`);
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  assert(buffer[24] === 8 && buffer[25] === 2, `${relative} düz renk PNG değil.`);
  let offset = 8;
  const parts = [];
  while (offset + 8 < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IDAT") {
      parts.push(data);
    }
    if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts));
  return {
    width,
    height,
    pixel(x, y) {
      const index = y * (width * 3 + 1) + 1 + x * 3;
      return [raw[index], raw[index + 1], raw[index + 2]];
    },
  };
}

function near(color, expected, slack) {
  return color.every((channel, index) => Math.abs(channel - expected[index]) <= slack);
}

for (const file of ["assets/icon.png", "assets/adaptive-icon.png", "assets/splash-icon.png"]) {
  const image = readPng(file);
  assert(image.width === 1024 && image.height === 1024, `${file} 1024 ikon değil.`);
  assert(near(image.pixel(0, 0), [11, 11, 11], 0), `${file} koyu zeminde değil.`);
  assert(near(image.pixel(512, 512), [212, 175, 55], 30), `${file} vurgu rengi eksik.`);
}
const favicon = readPng("assets/favicon.png");
assert(favicon.width === 64 && near(favicon.pixel(0, 0), [11, 11, 11], 0), "Favicon koyu tema değil.");

const appJson = source("app.json");
assert(appJson.includes('"backgroundColor": "#0B1528"') && appJson.includes("com.drivepulse.app"), "Açılış zemini veya paket adı eksik.");
assert(appJson.includes("./assets/splash-icon.png") && appJson.includes("expo-splash-screen"), "Splash eklentisi bağlanmadı.");
const eas = JSON.parse(source("eas.json"));
assert(eas.build.preview.android.buildType === "apk" && eas.build.preview.ios.simulator === true, "Önizleme paketi APK olarak ayarlı değil.");
assert(source(".gitignore").includes(".env"), ".env takibe açık.");

const uiFiles = [
  "app/support.tsx",
  "src/features/support/SupportScreen.tsx",
  "src/features/support/FaqList.tsx",
  "src/features/cars/HomeHeader.tsx",
  "src/features/cars/HomeScreen.tsx",
  "src/features/cars/CarCard.tsx",
];
for (const file of uiFiles) {
  assert(!/#[0-9A-Fa-f]{3,8}/.test(source(file)), `${file} içine sabit renk yazıldı.`);
}
assert(source("src/features/support/SupportScreen.tsx").includes("Linking.openURL"), "Yol yardımı araması açılmıyor.");
assert(source("src/features/support/phone.ts").includes("tel:"), "Arama adresi telefona gitmiyor.");
assert(source("src/features/support/FaqList.tsx").includes("withTiming") && source("src/features/support/FaqList.tsx").includes("expanded"), "SSS akordeon değil.");
assert(!source("app/support.tsx").includes("RequireAuth"), "Yol yardımı girişe kilitlendi.");
assert(source("src/features/cars/HomeScreen.tsx").includes('router.push("/support")') && source("src/features/cars/HomeHeader.tsx").includes("onOpenSupport"), "Destek ana sayfadan açılmıyor.");
assert(source("src/features/auth/AccountPanel.tsx").includes('"/support"'), "Hesapta destek kısayolu yok.");
assert(source("src/features/diagnostics/HistoryScreen.tsx").includes("SEND_REPORT_LABEL") && source("src/features/vision/MechanicScreen.tsx").includes("SEND_REPORT_LABEL"), "Teşhis raporunu iletme kısayolu yok.");
assert(source("src/features/cars/CarCard.tsx").includes("memo(") && source("src/features/cars/HomeScreen.tsx").includes("onOpen={openCar}"), "Araç kartı her tuşta yeniden çiziliyor.");
assert(source("src/features/cars/HomeScreen.tsx").includes("<FlashList") && !source("src/features/cars/HomeScreen.tsx").includes("ScrollView"), "Araç listesi sanallaştırması bozuldu.");
assert(source("src/features/support/brief.ts").includes("DrivePulse teşhis raporu") && !source("src/features/support/brief.ts").includes("media_url"), "İletilen özete medya adresi eklendi.");
assert(!source("src/features/checkout/api.ts").includes("card") && !/card_number|cvv|\bpan\b/i.test(source("supabase/migrations/20251216120000_schema.sql")), "Kart alanı şemaya girdi.");

const secret = /AIza[0-9A-Za-z_-]{8,}|GEMINI_API_KEY|GOOGLE_MAPS_API_KEY|SUPABASE_SERVICE_ROLE|service_role|generativelanguage\.googleapis|places\.googleapis|maps\.googleapis|eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}/;

function walkClient() {
  const start = [];
  function collect(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        collect(full);
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        start.push(full);
      }
    }
  }
  collect(path.join(root, "app"));
  const seen = new Set();
  const queue = [...start];
  while (queue.length > 0) {
    const file = queue.pop();
    if (!file || seen.has(file)) {
      continue;
    }
    seen.add(file);
    const text = fs.readFileSync(file, "utf8");
    assert(!secret.test(text), `${path.relative(root, file)} istemciye gizli anahtar aldı.`);
    const specs = [
      ...text.matchAll(/from\s+["'](\.[^"']+)["']/g),
      ...text.matchAll(/import\s*\(\s*["'](\.[^"']+)["']\s*\)/g),
      ...text.matchAll(/import\s+["'](\.[^"']+)["']/g),
    ];
    for (const match of specs) {
      queue.push(...resolveAll(file, match[1]));
    }
  }
  return [...seen];
}

function resolveAll(fromFile, spec) {
  if (!spec?.startsWith(".") || /\.(css|png|jpg|jpeg|svg|json)$/.test(spec)) {
    return [];
  }
  const base = path.resolve(path.dirname(fromFile), spec);
  const found = new Set();
  if (fs.existsSync(base) && fs.statSync(base).isFile()) {
    found.add(base);
  }
  for (const ext of [".ts", ".tsx", ".js", ".jsx"]) {
    for (const platform of ["", ".web", ".native", ".ios", ".android"]) {
      const file = `${base}${platform}${ext}`;
      const index = path.join(base, `index${platform}${ext}`);
      if (fs.existsSync(file)) {
        found.add(file);
      }
      if (fs.existsSync(index)) {
        found.add(index);
      }
    }
  }
  assert(found.size > 0, `Çözülmeyen içe aktarma: ${spec} <- ${path.relative(root, fromFile)}`);
  return [...found];
}

const client = walkClient();
for (const forbidden of ["vision/engine.ts", "audio/engine.ts", "places/engine.ts"]) {
  assert(!client.some((file) => file.replaceAll("\\", "/").endsWith(forbidden)), `${forbidden} istemci paketine girdi.`);
}
const config = source("app.config.js");
assert(config.includes("process.env.GOOGLE_MAPS_API_KEY") && !config.includes("AIza") && !/eyJ[A-Za-z0-9_-]{12,}/.test(config), "Harita anahtarı yapılandırmaya yazıldı.");
for (const file of ["supabase/functions/diagnose-light/index.ts", "supabase/functions/diagnose-sound/index.ts", "supabase/functions/nearby-places/index.ts"]) {
  const text = source(file);
  assert(text.includes("Deno.env.get") && !text.includes("AIza"), `${file} anahtarı kodda tutuyor.`);
}
assert(source("src/services/supabase.ts").includes("process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY"), "İstemci anon anahtarı ortamdan okumuyor.");

const migrations = fs
  .readdirSync(path.join(root, "supabase", "migrations"))
  .filter((file) => file.endsWith(".sql"))
  .map((file) => source(path.join("supabase", "migrations", file)))
  .join("\n");
for (const table of ["profiles", "bookings", "favorites", "ai_diagnostics", "cars", "support_requests"]) {
  assert(migrations.includes(`alter table public.${table} enable row level security`), `${table} RLS kapalı.`);
}
assert(migrations.includes("id = auth.uid()") && migrations.includes("user_id = auth.uid()"), "Satır kilidi auth.uid() kullanmıyor.");
assert(/support_requests_admin_update/i.test(migrations), "Yönetici destek yanıtı politikası yok.");
assert(/support_requests_select_own/i.test(migrations), "Kullanıcı kendi destek kaydını göremiyor.");
const carPolicies = [...migrations.matchAll(/create policy\s+\w+\s+on public\.cars\s+for\s+(\w+)/gi)].map((match) => match[1].toLowerCase());
assert(carPolicies.includes("select") && carPolicies.includes("insert") && carPolicies.includes("update"), "Araç yazma politikası eksik.");
assert(migrations.includes("cars_admin_insert") && migrations.includes("public.is_admin()"), "Araç yazması yöneticiye kilitlenmedi.");
assert(migrations.includes("cars_owner_insert") && migrations.includes("owner_id = auth.uid()"), "Araç sahibi kendi ilanını yazamıyor.");
assert(migrations.includes("listing_status = 'approved'"), "Onaysız ilan müşteri listesine açık.");
assert(source("src/features/auth/AccountPanel.tsx").includes('"/host"') && source("src/features/listings/HostListingsScreen.tsx").includes("<FlashList"), "Araç sahibi ilan girişi yok.");
assert(source("src/features/listings/HostListingsScreen.tsx").includes('"/host/bulk"') && source("src/features/listings/HostBulkScreen.tsx").includes("<FlashList"), "Galeri toplu araç ekleme yok.");
assert(source("src/features/listings/HostCarEditScreen.tsx").includes("Kaydet ve yenisini ekle") && source("src/features/listings/HostListingsScreen.tsx").includes("Kopyala"), "Galeri için hızlı ilan kısayolu yok.");
assert(source("app/host/bulk.tsx").includes("RequireAuth"), "Toplu ilan ekranı oturumsuz açılıyor.");
const bulkOk = parseBulkCsv(BULK_CSV_SAMPLE);
assert(!bulkOk.error && bulkOk.rows.length === 2 && bulkOk.rows.every((row) => !row.error), "Galeri örnek CSV okunamadı.");
assert(bulkOk.rows[1]?.draft.category === "electric" && bulkOk.rows[1]?.draft.fuelType === "electric", "Elektrikli galeri satırı eşlenmedi.");
assert(Boolean(parseBulkCsv("marka;model;gunluk_ucret\nX;Y;abc").rows[0]?.error), "Bozuk galeri satırı kabul edildi.");
assert(source("src/features/admin/AdminHomeScreen.tsx").includes('adminHref("listings")'), "Yönetici ilan onayı yok.");
assert(source("src/features/admin/path.ts").includes("EXPO_PUBLIC_ADMIN_PATH"), "Yönetim yolu ortam değişkeninden okunmuyor.");
assert(migrations.includes("audit_logs") && migrations.includes("is_staff()"), "Rol ayrımı veya işlem kaydı yok.");
assert(source("src/features/listings/photos.ts").includes("1024") && source("src/features/listings/photos.ts").includes("0.8"), "İlan fotoğrafı sıkıştırılmıyor.");
assert(source("app/host/index.tsx").includes("RequireAuth") && source("app/[panel]/listings.tsx").includes("RequireSuperAdmin"), "İlan ekranları yetkisiz açılıyor.");
assert(source("app/admin/index.tsx").includes("AdminGoneScreen") && !source("app/admin/index.tsx").includes("AdminHomeScreen"), "Eski /admin yolu paneli açıyor.");
assert(migrations.includes("ai_diagnostics.user_id = auth.uid()"), "Başkasının teşhisi destek kaydına bağlanabiliyor.");

async function expectDenied(client, sql, params) {
  await client.query("savepoint denied");
  try {
    await client.query(sql, params);
    await client.query("rollback to savepoint denied");
    throw new Error("yasak yazma kabul edildi");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message === "yasak yazma kabul edildi") {
      throw error;
    }
    await client.query("rollback to savepoint denied");
    assert(/row-level security|permission denied|42501/i.test(message), message);
  }
}

async function verifyDatabase() {
  await migrateOnly();
  const runtimePath = path.join(root, ".local", "runtime.json");
  assert(fs.existsSync(runtimePath), "Yerel veritabanı çalışmıyor.");
  const runtime = JSON.parse(fs.readFileSync(runtimePath, "utf8"));
  const client = new pg.Client(runtime.db);
  await client.connect();
  try {
    const locked = await client.query(
      `select c.relname
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public'
         and c.relrowsecurity
         and c.relname = any($1::text[])`,
      [["profiles", "bookings", "favorites", "ai_diagnostics", "cars", "support_requests"]],
    );
    assert(locked.rowCount === 6, "Canlı şemada RLS eksik.");
    const supportCmds = await client.query(`select cmd from pg_policies where schemaname = 'public' and tablename = 'support_requests'`);
    const cmds = supportCmds.rows.map((item) => item.cmd).sort();
    assert(cmds.includes("INSERT") && cmds.includes("SELECT") && cmds.includes("UPDATE"), `Destek politikası kaydı: ${cmds.join()}`);
    const cardColumns = await client.query(
      `select column_name from information_schema.columns
       where table_schema = 'public' and column_name ~* 'card|cvv|pan'`,
    );
    assert(cardColumns.rowCount === 0, "Kart sütunu veritabanında duruyor.");

    await client.query("begin");
    await client.query(`insert into auth.users (id, email) values ($1, $2), ($3, $4) on conflict (id) do nothing`, [
      USER_A,
      "faz12-a@drivepulse.test",
      USER_B,
      "faz12-b@drivepulse.test",
    ]);
    await client.query(
      `insert into public.ai_diagnostics (id, user_id, media_kind, media_url, light_name, urgency, explanation, immediate_action, needed_service_type)
       values ($1, $2, 'image', 'phase12-trace', 'Lastik basıncı', 'medium', 'Ön lastikler düşük.', 'Havayı kontrol et.', 'gas_station'),
              ($3, $4, 'audio', 'phase12-trace-b', 'Motor', 'low', 'Ses düzenli.', 'Sürüşe devam et.', 'mechanic')
       on conflict (id) do nothing`,
      [DIAG_A, USER_A, DIAG_B, USER_B],
    );
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [USER_A]);
    await client.query("set local role authenticated");
    const inserted = await client.query(
      `insert into public.support_requests (user_id, diagnostic_id, body) values ($1, $2, $3) returning id`,
      [USER_A, DIAG_A, row.body],
    );
    assert(inserted.rowCount === 1, "Sahip kendi raporunu iletemedi.");
    const own = await client.query(`select body from public.support_requests where id = $1`, [inserted.rows[0].id]);
    assert(own.rows[0]?.body === row.body, "İletilen özet okunamadı.");
    await client.query("reset role");
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [USER_B]);
    await client.query("set local role authenticated");
    const hidden = await client.query(`select id from public.support_requests where id = $1`, [inserted.rows[0].id]);
    assert(hidden.rowCount === 0, "Başka kullanıcı destek kaydını gördü.");
    await expectDenied(
      client,
      `insert into public.support_requests (user_id, diagnostic_id, body) values ($1, $2, $3)`,
      [USER_B, DIAG_A, row.body],
    );
    await client.query("reset role");
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [USER_A]);
    await client.query("set local role authenticated");
    await expectDenied(
      client,
      `insert into public.support_requests (user_id, diagnostic_id, body) values ($1, $2, $3)`,
      [USER_A, DIAG_B, row.body],
    );
    await client.query(`update public.support_requests set body = $1 where diagnostic_id = $2`, [
      "Bu metin değişmemeli. DrivePulse teslim metni.",
      DIAG_A,
    ]);
    const unchanged = await client.query(`select body from public.support_requests where diagnostic_id = $1`, [DIAG_A]);
    assert(unchanged.rows[0]?.body === row.body, "Destek kaydı istemciden güncellendi.");
    await client.query("set local role anon");
    const cars = await client.query("select count(*)::int as total from public.cars");
    assert(cars.rows[0].total >= 0, "Araç listesi anonime kapandı.");
    await expectDenied(client, "select id from public.support_requests", []);
    await expectDenied(
      client,
      `insert into public.cars (brand, model, year, category, daily_price, fuel_type, transmission, recommended_tire_pressure_psi, engine_type, image_urls, power_hp, fuel_consumption_l_per_100km, seats, trunk_liters)
       values ('X', 'Y', 2024, 'luxury', 100, 'gasoline', 'automatic', 32, '1.0', array['https://example.test/car.jpg'], 100, 5, 5, 300)`,
      [],
    );
    await client.query("rollback");
  } finally {
    await client.end();
  }
}

verifyDatabase()
  .then(() => {
    console.log("PASS faz 12 destek, güvenlik ve yayına hazırlık");
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
