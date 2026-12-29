import fs from "node:fs";
import { register } from "node:module";
import path from "node:path";

import pg from "pg";

register("./ts-resolve-hook.mjs", import.meta.url);

const { formatBillableDays, formatElapsed, formatMoney, priceQuote } = await import("../src/features/booking/pricing.ts");
const {
  BUSY_DAY_REASON,
  CLOSED_MONTH_REASON,
  dayAvailability,
  DEFAULT_SLOT,
  FAR_MONTH_REASON,
  hasValidPair,
  INVALID_SLOT_REASON,
  monthCells,
  pairIssue,
  PAST_DAY_REASON,
  preferredPair,
  pressDay,
  RANGE_BUSY_REASON,
  selectionRole,
  shiftMonth,
  SLOT_BUSY_REASON,
  SLOT_STEP_MINUTES,
  TIME_SLOTS,
  toWindows,
} = await import("../src/features/booking/schedule.ts");

const { Client } = pg;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const CLIO = "10000000-0000-4000-8000-000000000002";
const EGEA = "10000000-0000-4000-8000-000000000001";
const USER = "20000000-0000-4000-8000-00000000006a";
const OTHER = "20000000-0000-4000-8000-00000000006b";

function at(year: number, month: number, day: number, hour: number, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function minutesBetween(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 60000);
}

const now = at(2026, 12, 16, 15);
const held = [{ startsAt: at(2026, 12, 20, 10).getTime(), endsAt: at(2026, 12, 22, 10).getTime() }];

assert(TIME_SLOTS[0] === "08:00", "İlk saat 08:00 değil.");
assert(TIME_SLOTS[TIME_SLOTS.length - 1] === "20:00", "Son saat 20:00 değil.");
assert(TIME_SLOTS.length === 25, "Saat dilimi sayısı hatalı.");
assert(
  TIME_SLOTS.every((slot, index) => {
    if (index === 0) {
      return true;
    }
    const [prevHour, prevMinute] = TIME_SLOTS[index - 1]!.split(":").map(Number);
    const [hour, minute] = slot.split(":").map(Number);
    return hour! * 60 + minute! - (prevHour! * 60 + prevMinute!) === SLOT_STEP_MINUTES;
  }),
  "Saatler 30 dakikalık değil.",
);
assert(DEFAULT_SLOT === "10:00", "Varsayılan saat 10:00 değil.");

const december = monthCells(2026, 11);
assert(december[0] === null, "Aralık 2026 pazartesi hizasını kaçırdı.");
assert(december[1]?.key === "2026-12-01" && december[1]?.day === 1, "Ayın ilk günü yanlış hücrede.");

assert(dayAvailability("2026-12-15", held, now) === "past", "Geçmiş gün açık kaldı.");
assert(dayAvailability("2026-12-16", held, now) === "open", "Bugün kapanmış göründü.");
assert(dayAvailability("2026-12-16", [], at(2026, 12, 16, 20)) === "closed", "Kapanmış gün seçilebilir kaldı.");
assert(dayAvailability("2026-12-20", held, now) === "open", "Kısmi dolu gün tamamen kapandı.");
assert(dayAvailability("2026-12-21", held, now) === "busy", "Dolu gün seçilebilir kaldı.");
assert(dayAvailability("2026-12-22", held, now) === "open", "Teslim sabahından sonrası kapalı kaldı.");

const pastTap = pressDay(null, null, "2026-12-15", held, now);
assert(pastTap.pickupKey === null && pastTap.notice?.text === PAST_DAY_REASON, "Geçmiş güne basınca neden yazılmadı.");
const busyTap = pressDay("2026-12-18", null, "2026-12-21", held, now);
assert(busyTap.pickupKey === "2026-12-18" && busyTap.notice?.text === BUSY_DAY_REASON, "Dolu gün seçime girdi.");
const spanning = pressDay("2026-12-20", null, "2026-12-22", held, now);
assert(spanning.dropoffKey === null && spanning.notice?.text === RANGE_BUSY_REASON, "Dolu aralık kabul edildi.");
const sameDay = pressDay("2026-12-20", null, "2026-12-20", held, now);
assert(sameDay.dropoffKey === "2026-12-20" && sameDay.notice === null, "Boş sabah kiralaması kapandı.");
const morning = preferredPair("2026-12-20", "2026-12-20", held, now);
assert(morning?.pickup === "08:00" && morning.dropoff === "10:00", "Varsayılan saat dolu rezervasyonun üstüne bindi.");
const after = pressDay(null, null, "2026-12-22", held, now);
const nextDay = pressDay(after.pickupKey, after.dropoffKey, "2026-12-23", held, now);
assert(nextDay.pickupKey === "2026-12-22" && nextDay.dropoffKey === "2026-12-23", "Müsait aralık kurulamadı.");
const later = preferredPair("2026-12-22", "2026-12-23", held, now);
assert(later?.pickup === "10:00" && later.dropoff === "10:00", "Teslimden sonraki varsayılan saat kaydı.");
assert(hasValidPair("2026-12-20", "2026-12-22", held, now) === false, "Çakışan aralıkta boş saat bulundu.");

assert(pairIssue("2026-12-22", "10:00", "2026-12-23", "10:00", held, now) === null, "Bitişik kiralama çakıştı.");
assert(
  pairIssue("2026-12-22", "10:00", "2026-12-22", "09:30", held, now)?.text === "Teslim saati alıştan sonra olmalı.",
  "Ters saat kabul edildi.",
);
assert(pairIssue("2026-12-20", "10:00", "2026-12-20", "18:00", held, now)?.text === SLOT_BUSY_REASON, "Dolu alış saati açıktı.");
assert(pairIssue("2026-12-22", "08:00", "2026-12-22", "09:30", held, now)?.text === SLOT_BUSY_REASON, "Rezervasyon içindeki saat açıktı.");
assert(pairIssue("2026-12-20", "08:00", "2026-12-20", "10:00", held, now) === null, "Rezervasyon başında teslim kapanmış.");
assert(pairIssue("2026-12-20", "08:00", "2026-12-22", "10:00", held, now)?.text === RANGE_BUSY_REASON, "Ortası dolu aralık geçti.");
assert(pairIssue("2026-12-20", "10:15", "2026-12-21", "10:00", [], now)?.text === INVALID_SLOT_REASON, "30 dakika dışı saat geçti.");
assert(pairIssue("2026-12-20", "07:30", "2026-12-21", "10:00", [], now)?.text === INVALID_SLOT_REASON, "Açılış öncesi saat geçti.");
assert(pairIssue("2026-12-16", "08:00", "2026-12-17", "10:00", [], now)?.text === "Bu saat geçti. İleride bir saat seç.", "Geçmiş saat kabul edildi.");

const blockedMonth = shiftMonth(2026, 11, -1, now);
assert(blockedMonth.month === 11 && blockedMonth.notice?.text === CLOSED_MONTH_REASON, "Geçmiş ay açıldı.");
const nextYear = shiftMonth(2026, 11, 12, now);
assert(nextYear.year === 2027 && nextYear.month === 11 && nextYear.notice === null, "Bir yıl sonrası kapandı.");
const tooFar = shiftMonth(2026, 11, 13, now);
assert(tooFar.notice?.text === FAR_MONTH_REASON, "Bir yıldan sonrası açıldı.");
assert(selectionRole("2026-12-21", "2026-12-20", "2026-12-23") === "middle", "Aralık ortası işaretlenmedi.");
assert(toWindows([{ startsAt: "not-a-date", endsAt: "2026-12-22T10:00:00Z" }]) === null, "Bozuk müsaitlik sessizce yutuldu.");

const weekStart = at(2026, 12, 20, 10);
const weekEnd = at(2026, 12, 27, 10);
const week = priceQuote(1850, weekStart, weekEnd);
assert(week != null, "7 günlük tutar hesaplanmadı.");
assert(minutesBetween(weekStart, weekEnd) === 7 * 24 * 60, "7 günün saati hatalı.");
assert(week.billableDays === 7 && week.hours === 168, "7 gün faturalanamadı.");
assert(week.rental === 12950, "7 gün araç bedeli hatalı.");
assert(week.discount === 1942.5, "Haftalık indirim %15 değil.");
assert(week.insurance === 1295, "Sigorta %10 değil.");
assert(week.total === 12302.5, "İndirimli genel toplam hatalı.");
assert(Math.round(week.total * 100) === Math.round(week.rental * 100) - Math.round(week.discount * 100) + Math.round(week.insurance * 100), "Kalemler toplama uymuyor.");
assert(formatElapsed(week.minutes) === "7 gün · 168 saat", "Süre metni hatalı.");
assert(formatBillableDays(week.billableDays) === "7 gün", "Faturalanan gün metni hatalı.");
assert(formatMoney(week.discount) === "1.942,50 TL", "İndirim tutarı biçimi hatalı.");
assert(formatMoney(week.total) === "12.302,50 TL", "Genel toplam biçimi hatalı.");
assert(formatMoney(1850) === "1.850 TL", "Tam tutar kuruşlu yazıldı.");

const six = priceQuote(1850, weekStart, at(2026, 12, 26, 10));
assert(six != null && six.billableDays === 6 && six.discount === 0 && six.insurance === 1110 && six.total === 12210, "6 günde indirim uygulandı.");
const rounded = priceQuote(1850, weekStart, at(2026, 12, 27, 9, 30));
assert(rounded != null && rounded.billableDays === 7 && rounded.discount === 1942.5, "7 güne yuvarlanan süre indirimsiz kaldı.");
assert(formatElapsed(rounded.minutes) === "6 gün 23,5 saat", "Artık süre metni hatalı.");
const two = priceQuote(1850, weekStart, at(2026, 12, 22, 10));
assert(two != null && two.billableDays === 2 && two.discount === 0 && two.total === 4070, "2 gün hesabı hatalı.");
const halfHour = priceQuote(1850, weekStart, at(2026, 12, 20, 10, 30));
assert(halfHour != null && halfHour.minutes === 30 && halfHour.billableDays === 1 && halfHour.total === 2035, "30 dakika 1 güne yuvarlanmadı.");
assert(formatElapsed(halfHour.minutes) === "0,5 saat", "Yarım saat metni hatalı.");
assert(priceQuote(0, weekStart, weekEnd) === null, "Sıfır ücret hesaplandı.");
assert(priceQuote(1850, weekEnd, weekStart) === null, "Ters aralık hesaplandı.");

const root = process.cwd();
function source(relative: string) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

const screen = source("src/features/booking/BookingScreen.tsx");
const calendar = source("src/features/booking/RangeCalendar.tsx");
const times = source("src/features/booking/TimeSlots.tsx");
const prices = source("src/features/booking/PriceBreakdown.tsx");
const api = source("src/features/booking/api.ts");
const migration = source("supabase/migrations/20251216160000_car_busy_windows.sql");
const route = source("app/booking.tsx");

for (const file of [screen, calendar, times, prices, api]) {
  assert(!/#[0-9A-Fa-f]{3,8}/.test(file), "Rezervasyon ekranına sabit renk yazıldı.");
}
assert(route.includes("BookingScreen"), "Tarih ekranı rotaya bağlanmadı.");
assert(screen.includes("<RangeCalendar"), "Aralık takvimi yok.");
assert(screen.includes("<TimeSlots"), "Saat seçici yok.");
assert(screen.includes("<PriceBreakdown"), "Ücret dökümü yok.");
assert(screen.includes("ScheduleSkeleton"), "Müsaitlik yüklenirken iskelet yok.");
assert(screen.includes("<RequireAuth>"), "Tarih ekranı oturumsuz açılıyor.");
assert(screen.includes("fetchBusyWindows"), "Takvim dolu günleri okumuyor.");
assert(calendar.includes("<GlassCard"), "Takvim cam kartta değil.");
assert(calendar.includes("Geçmiş tarihler ve dolu günler seçilemez."), "Seçilememe nedeni takvimde yok.");
assert(times.includes("horizontal"), "Saat seçici kaydırıcı değil.");
assert(times.includes("30 dakikada bir"), "Saat dilimi açıklaması yok.");
assert(prices.includes("Sigorta"), "Sigorta kalemi yok.");
assert(prices.includes("Haftalık indirim"), "İndirim kalemi yok.");
assert(prices.includes("Genel toplam"), "Genel toplam yok.");
assert(prices.includes("PRICE_RULE"), "Ücret kuralı gizlendi.");
assert(api.includes('rpc("car_busy_windows"'), "Müsaitlik fonksiyonu çağrılmıyor.");
assert(migration.includes("security definer"), "Müsaitlik fonksiyonu satır kilidini aşmıyor.");
assert(migration.includes("status = 'active'"), "İptal rezervasyon takvimi kilitliyor.");
assert(migration.includes("revoke all on function public.car_busy_windows"), "Fonksiyon herkese açık kaldı.");
assert(!migration.includes("user_id"), "Müsaitlik sorgusu kullanıcı kimliği taşıyor.");
assert(!migration.includes("total_amount"), "Müsaitlik sorgusu tutar taşıyor.");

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

async function rest(url: string, anonKey: string, token: string, resource: string, body?: unknown) {
  const response = await fetch(`${url}/rest/v1/${resource}`, {
    method: body ? "POST" : "GET",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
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

async function verifyDatabase() {
  const runtimePath = path.join(root, ".local", "runtime.json");
  assert(fs.existsSync(runtimePath), "Yerel veritabanı çalışmıyor.");
  const env = readEnvFile(path.join(root, ".env"));
  assert(env.EXPO_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1:54321"), "Doğrulama yalnızca yerel API adresine bakar.");
  assert(env.EXPO_PUBLIC_SUPABASE_ANON_KEY, "Anon anahtarı .env içinde yok.");
  const runtime = JSON.parse(fs.readFileSync(runtimePath, "utf8")) as {
    db: pg.ClientConfig;
    tokens: { userA: string };
  };
  const client = new Client(runtime.db);
  await client.connect();
  try {
    await client.query("begin");
    await client.query("delete from auth.users where id = any($1::uuid[])", [[USER, OTHER]]);
    await client.query("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [
      USER,
      "faz6-a@drivepulse.test",
      OTHER,
      "faz6-b@drivepulse.test",
    ]);
    const freeCars = await client.query<{ id: string }>(
      `select id from public.cars c
       where not exists (
         select 1 from public.bookings b
         where b.car_id = c.id
           and b.status = 'active'
           and (
             tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange('2028-03-08T10:00:00Z', '2028-03-13T10:00:00Z', '[)')
             or tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange('2020-01-01T10:00:00Z', '2020-01-03T10:00:00Z', '[)')
           )
       )
       order by id
       limit 2`,
    );
    const fixtureCar = freeCars.rows[0]?.id;
    const otherCar = freeCars.rows[1]?.id;
    assert(fixtureCar && otherCar, "Takvim provası için boş araç kalmadı.");
    await client.query(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status)
       values
         ($1, $2, '2028-03-10T10:00:00Z', '2028-03-12T10:00:00Z', 3700, 'active'),
         ($1, $2, '2028-03-18T10:00:00Z', '2028-03-19T10:00:00Z', 1850, 'cancelled'),
         ($1, $2, '2028-04-02T10:00:00Z', '2028-04-03T10:00:00Z', 1850, 'completed'),
         ($1, $2, '2020-01-01T10:00:00Z', '2020-01-03T10:00:00Z', 1850, 'active'),
         ($1, $3, '2028-03-08T10:00:00Z', '2028-03-09T10:00:00Z', 1650, 'active')`,
      [USER, fixtureCar, otherCar],
    );

    const definition = await client.query<{ prosecdef: boolean; proconfig: string[] | null; result: string }>(
      `select p.prosecdef, p.proconfig, pg_get_function_result(p.oid) as result
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'car_busy_windows'`,
    );
    assert(definition.rows[0]?.prosecdef === true, "Müsaitlik fonksiyonu sahip haklarıyla çalışmıyor.");
    assert(definition.rows[0]?.proconfig?.some((item) => item.startsWith("search_path=")), "Arama yolu kilitlenmedi.");
    assert(definition.rows[0]?.result.includes("starts_at") && definition.rows[0]?.result.includes("ends_at"), "Dönüş penceresi eksik.");
    assert(!definition.rows[0]?.result.includes("user_id"), "Dönüş kullanıcı kimliği içeriyor.");

    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [OTHER]);
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: OTHER, role: "authenticated" }),
    ]);
    await client.query("set local role authenticated");
    const hidden = await client.query<{ total: number }>("select count(*)::int as total from public.bookings");
    assert(hidden.rows[0]?.total === 0, "Başka kullanıcının rezervasyonu tabloya açıldı.");
    const windows = await client.query<{ starts_at: Date; ends_at: Date }>(
      "select * from public.car_busy_windows($1)",
      [fixtureCar],
    );
    assert(windows.rows.length === 1, "Aktif pencere sayısı hatalı.");
    assert(windows.rows[0]?.starts_at.toISOString() === "2028-03-10T10:00:00.000Z", "Dolu aralığın başlangıcı kaydı.");
    assert(windows.rows[0]?.ends_at.toISOString() === "2028-03-12T10:00:00.000Z", "Dolu aralığın bitişi kaydı.");
    assert(Object.keys(windows.rows[0] ?? {}).sort().join() === "ends_at,starts_at", "Müsaitlik fazladan kolon döndürdü.");

    await client.query("reset role");
    const privilege = await client.query<{ anon: boolean; auth: boolean; pub: boolean }>(
      `select has_function_privilege('anon', 'public.car_busy_windows(uuid)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.car_busy_windows(uuid)', 'execute') as auth,
              has_function_privilege('public', 'public.car_busy_windows(uuid)', 'execute') as pub`,
    );
    assert(privilege.rows[0]?.anon === false, "Anonim müsaitlik fonksiyonunu çağırabiliyor.");
    assert(privilege.rows[0]?.pub === false, "Fonksiyon public rolüne açık.");
    assert(privilege.rows[0]?.auth === true, "Oturum açmış kullanıcı dolu günleri okuyamıyor.");

    await client.query("savepoint anon_call");
    let anonBlocked = false;
    try {
      await client.query("set local role anon");
      await client.query("select * from public.car_busy_windows($1)", [fixtureCar]);
    } catch (error) {
      anonBlocked = error instanceof Error && /permission denied/i.test(error.message);
      await client.query("rollback to savepoint anon_call");
    }
    assert(anonBlocked, "Anonim çağrı veritabanında engellenmedi.");
    await client.query("reset role");
    await client.query("select set_config('request.jwt.claim.sub', '', true)");
    await client.query("select set_config('request.jwt.claims', '', true)");

    await client.query("savepoint overlap");
    let overlapped = false;
    try {
      await client.query(
        `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status)
         values ($1, $2, '2028-03-11T10:00:00Z', '2028-03-13T10:00:00Z', 3700, 'active')`,
        [USER, fixtureCar],
      );
    } catch (error) {
      overlapped = typeof error === "object" && error != null && "code" in error && error.code === "23P01";
      await client.query("rollback to savepoint overlap");
    }
    assert(overlapped, "Çakışan aktif rezervasyon yazılabildi.");

    await client.query(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status)
       values ($1, $2, '2028-03-12T10:00:00Z', '2028-03-13T10:00:00Z', 1850, 'active')`,
      [USER, fixtureCar],
    );
    const adjacent = await client.query<{ total: number }>(
      "select count(*)::int as total from public.car_busy_windows($1)",
      [fixtureCar],
    );
    assert(adjacent.rows[0]?.total === 2, "Bitişik rezervasyon takvime yazılmadı.");
    await client.query("rollback");

    await client.query("select pg_notify('pgrst', 'reload schema')");
    await new Promise((resolve) => setTimeout(resolve, 800));
    const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
    const url = env.EXPO_PUBLIC_SUPABASE_URL!;
    const preflight = await fetch(`${url}/rest/v1/rpc/car_busy_windows`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:8081",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "apikey,authorization,content-type",
      },
    });
    assert(preflight.status === 204, "Tarayıcı ön kontrolü dolu gün çağrısını kesti.");

    const anonCall = await rest(url, anonKey, anonKey, "rpc/car_busy_windows", { target_car: CLIO });
    assert(anonCall.status === 401 || anonCall.status === 403, "Anonim API dolu günleri okudu.");
    const authCall = await rest(url, anonKey, runtime.tokens.userA, "rpc/car_busy_windows", { target_car: CLIO });
    assert(authCall.status === 200 && Array.isArray(authCall.body), `Oturumlu API dolu günleri vermedi: ${authCall.status}`);
    for (const row of authCall.body as Record<string, unknown>[]) {
      assert(Object.keys(row).sort().join() === "ends_at,starts_at", "API müsaitlik satırı fazla alan taşıyor.");
    }
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}

verifyDatabase()
  .then(() => {
    console.log("PASS faz 6 takvim, müsaitlik ve ücret");
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
