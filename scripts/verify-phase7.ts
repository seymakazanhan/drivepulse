import fs from "node:fs";
import { register } from "node:module";
import path from "node:path";

import pg from "pg";

register("./ts-resolve-hook.mjs", import.meta.url);

const { approvePayment, formatCvvInput, formatExpiryInput, formatHolderInput, formatPanInput, luhnValid, previewPan } = await import(
  "../src/features/checkout/card.ts"
);
const { bookingDraftSchema } = await import("../src/features/checkout/draft.ts");
const { parseDriver } = await import("../src/features/checkout/driver.ts");
const {
  BOOKING_AUTH,
  BOOKING_CAR_MISSING,
  BOOKING_OVERLAP,
  BOOKING_SAVE_ERROR,
  DRIVER_ERROR,
  bookingFailure,
  isPnrCollision,
} = await import("../src/features/checkout/errors.ts");
const { EMPTY_EXTRAS, quoteWithExtras, toggleExtra } = await import("../src/features/checkout/extras.ts");
const { createPnr, PNR_PATTERN } = await import("../src/features/checkout/pnr.ts");
const { amountParam, describeInstant, parseConfirmation, parseInstant, windowIssue } = await import("../src/features/checkout/present.ts");
const { priceQuote } = await import("../src/features/booking/pricing.ts");
const { SLOT_BUSY_REASON } = await import("../src/features/booking/schedule.ts");

const { Client } = pg;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const now = new Date(2026, 11, 16, 15, 0, 0, 0);
const validCard = {
  number: "4242 4242 4242 4242",
  expiry: "12/30",
  cvv: "123",
  holder: "Ayşe Yılmaz",
};

assert(luhnValid("4242424242424242"), "Visa test kartı Luhn'dan geçmedi.");
assert(luhnValid("5555555555554444"), "Mastercard test kartı Luhn'dan geçmedi.");
assert(luhnValid("378282246310005"), "Amex test kartı Luhn'dan geçmedi.");
assert(!luhnValid("4242424242424241"), "Bozuk kart numarası geçerli sayıldı.");
assert(!luhnValid("0000000000000000"), "Sıfırlardan oluşan numara geçerli sayıldı.");
assert(!luhnValid("4242"), "Kısa numara geçerli sayıldı.");

const approved = approvePayment(validCard, now);
assert(approved.approved === true, "Geçerli kart onaylanmadı.");
assert(!JSON.stringify(approved).includes("4242424242424242"), "Onay nesnesi kart numarasını geri verdi.");

const broken = approvePayment({ ...validCard, number: "4242424242424241" }, now);
assert(broken.approved === false && broken.fields.number.includes("geçersiz"), "Luhn hatası yazılmadı.");
const expired = approvePayment({ ...validCard, expiry: "11/26" }, now);
assert(expired.approved === false && expired.fields.expiry.includes("geçmiş"), "Geçmiş kart kabul edildi.");
const soon = approvePayment({ ...validCard, expiry: "12/26" }, now);
assert(soon.approved === true, "Bu ayın kartı erken reddedildi.");
const far = approvePayment({ ...validCard, expiry: "12/42" }, now);
assert(far.approved === false && far.fields.expiry.includes("ileride"), "Uzak son kullanma kabul edildi.");
const shortCvv = approvePayment({ ...validCard, cvv: "12" }, now);
assert(shortCvv.approved === false && shortCvv.fields.cvv.includes("3 hane"), "Kısa CVV kabul edildi.");
const amex = approvePayment({ ...validCard, number: "378282246310005", cvv: "1234" }, now);
assert(amex.approved === true, "Amex güvenlik kodu 4 hane kabul edilmedi.");
const amexShort = approvePayment({ ...validCard, number: "378282246310005", cvv: "123" }, now);
assert(amexShort.approved === false && amexShort.fields.cvv.includes("4 hane"), "Amex CVV 3 hane kabul edildi.");
const shortName = approvePayment({ ...validCard, holder: "A" }, now);
assert(shortName.approved === false && shortName.fields.holder.length > 0, "Kısa ad kabul edildi.");

assert(formatPanInput("4242-4242-4242-4242") === "4242 4242 4242 4242", "Kart numarası gruplanmadı.");
assert(formatExpiryInput("1226") === "12/26", "Son kullanma biçimi hatalı.");
assert(formatCvvInput("12ab34") === "1234", "CVV rakam dışı karakter tuttu.");
assert(formatHolderInput("Ayşe 12 Yılmaz") === "Ayşe  Yılmaz", "Kart adı rakam tuttu.");
assert(previewPan("") === "•••• •••• •••• ••••", "Boş kart önizlemesi hatalı.");

const week = priceQuote(1850, new Date(2026, 11, 20, 10), new Date(2026, 11, 27, 10));
assert(week != null, "Kiralama tutarı yok.");
const covered = quoteWithExtras(week, { ...EMPTY_EXTRAS, fullCoverage: true });
assert(covered != null && covered.total === 13842.5, "Tam kasko 7 güne eklenmedi.");
const all = quoteWithExtras(week, { fullCoverage: true, extraDriver: true, babySeat: true });
assert(all != null && all.lines.length === 3 && all.total === 15072.5, "Ek paketlerin toplamı hatalı.");
assert(quoteWithExtras(week, EMPTY_EXTRAS)?.total === week.total, "Boş ek paket tutarı değiştirdi.");
assert(toggleExtra(toggleExtra(EMPTY_EXTRAS, "babySeat"), "babySeat").babySeat === false, "Ek paket seçimi geri alınmadı.");
assert(amountParam(all.total) === "15072.50", "Onay tutarı biçimi hatalı.");

const pnr = createPnr(() => new Uint8Array([0, 31, 32, 255, 10, 11]));
assert(pnr === "DP-A9A9LM" && PNR_PATTERN.test(pnr), "PNR biçimi hatalı.");
const seen = new Set<string>();
for (let index = 0; index < 40; index += 1) {
  const next = createPnr();
  assert(PNR_PATTERN.test(next), "Rastgele PNR biçimi bozuldu.");
  assert(!/[01IO]/.test(next.slice(3)), "PNR karışan karakter içeriyor.");
  seen.add(next);
}
assert(seen.size === 40, "PNR örnekleri çakıştı.");

const pickup = new Date(2026, 11, 20, 10, 0, 0, 0);
const dropoff = new Date(2026, 11, 22, 10, 0, 0, 0);
assert(parseInstant(pickup.toISOString())?.getTime() === pickup.getTime(), "Alış anı gidip gelmedi.");
assert(parseInstant("2026-12-20T10:00:00Z") === null, "Milisaniyesiz an kabul edildi.");
assert(describeInstant(new Date(2026, 11, 20, 10, 15, 0, 0)) === null, "30 dakika dışı saat takvime girdi.");
assert(windowIssue(pickup, dropoff, [], now) === null, "Boş takvimde aralık kapandı.");
assert(
  windowIssue(pickup, dropoff, [{ startsAt: pickup.getTime(), endsAt: dropoff.getTime() }], now) === SLOT_BUSY_REASON,
  "Dolu alış saati ödemeye açıldı.",
);

const draftPickup = pickup.toISOString();
const draftDropoff = dropoff.toISOString();
assert(
  bookingDraftSchema.safeParse({
    carId: "10000000-0000-4000-8000-000000000002",
    startsAt: draftPickup,
    endsAt: draftDropoff,
    totalAmount: 4070,
    fulfillment: "pickup",
    deliveryAddress: null,
  }).success,
  "Geçerli rezervasyon taslağı reddedildi.",
);
assert(
  bookingDraftSchema.safeParse({
    carId: "10000000-0000-4000-8000-000000000002",
    startsAt: draftDropoff,
    endsAt: draftPickup,
    totalAmount: 4070,
    fulfillment: "pickup",
    deliveryAddress: null,
  }).success === false,
  "Ters aralık taslağı kabul edildi.",
);
assert(
  bookingDraftSchema.safeParse({
    carId: "nope",
    startsAt: draftPickup,
    endsAt: draftDropoff,
    totalAmount: 4070,
    fulfillment: "pickup",
    deliveryAddress: null,
  }).success === false,
  "Bozuk araç kimliği kabul edildi.",
);
assert(
  bookingDraftSchema.safeParse({
    carId: "10000000-0000-4000-8000-000000000002",
    startsAt: draftPickup,
    endsAt: draftDropoff,
    totalAmount: 4520,
    fulfillment: "delivery",
    deliveryAddress: "kısa",
  }).success === false,
  "Kısa teslim adresi kabul edildi.",
);
assert(quoteWithExtras(week, EMPTY_EXTRAS, true)?.total === week.total + 450, "Adrese teslim ücreti eklenmedi.");

assert(bookingFailure({ code: "23P01", message: "bookings_no_active_overlap" }) === BOOKING_OVERLAP, "Çakışma mesajı hatalı.");
assert(
  bookingFailure({ code: "23503", message: "foreign key", details: 'Key (car_id) is not present in table "cars".' }) === BOOKING_CAR_MISSING,
  "Eksik araç mesajı hatalı.",
);
assert(
  bookingFailure({ code: "23503", message: "foreign key", details: 'Key (user_id) is not present in table "users".' }) === BOOKING_AUTH,
  "Eksik hesap araç hatası gibi göründü.",
);
assert(bookingFailure({ code: "42501", message: "row-level security" }) === BOOKING_AUTH, "Yetki mesajı hatalı.");
assert(bookingFailure({ code: "42501", message: "booking_license_required" }).includes("ehliyet"), "Ehliyet kapısı mesajı yazılmadı.");
assert(bookingFailure({ code: "23505", message: "duplicate", details: "pnr" }) === BOOKING_SAVE_ERROR, "PNR çakışması ham hata döndürdü.");
assert(isPnrCollision({ code: "23505", message: "duplicate key", details: "Key (pnr)=" }), "PNR çakışması anlaşılmadı.");
assert(!isPnrCollision({ code: "23505", message: "email" }), "Başka benzersizlik PNR sayıldı.");

const driver = parseDriver({ full_name: " Ayşe Yılmaz ", phone: "5551112233", license_status: "valid" });
assert(driver.fullName === "Ayşe Yılmaz" && driver.licenseStatus === "valid", "Sürücü profili okunmadı.");
let driverRejected = false;
try {
  parseDriver({ full_name: "Ayşe", phone: null, license_status: "unknown" });
} catch (error) {
  driverRejected = error instanceof Error && error.message === DRIVER_ERROR;
}
assert(driverRejected, "Bozuk ehliyet durumu sessizce geçti.");

const receipt = parseConfirmation({
  pnr,
  brand: "Renault",
  model: "Clio",
  pickup: pickup.toISOString(),
  dropoff: dropoff.toISOString(),
  total: amountParam(4070),
});
assert(receipt?.pnr === pnr && receipt.total === 4070, "Onay fişi kurulamadı.");
assert(parseConfirmation({ ...{ pnr: "CARD-4242", brand: "Renault", model: "Clio", pickup: pickup.toISOString(), dropoff: dropoff.toISOString(), total: "10" } }) === null, "Kart benzeri kod fiş oldu.");

const root = process.cwd();
function source(relative: string) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

const checkoutFiles = [
  "src/features/checkout/api.ts",
  "src/features/checkout/card.ts",
  "src/features/checkout/CardPreview.tsx",
  "src/features/checkout/CheckoutScreen.tsx",
  "src/features/checkout/CheckoutSummary.tsx",
  "src/features/checkout/ConfirmationScreen.tsx",
  "src/features/checkout/draft.ts",
  "src/features/checkout/driver.ts",
  "src/features/checkout/errors.ts",
  "src/features/checkout/extras.ts",
  "src/features/checkout/ExtraPackages.tsx",
  "src/features/checkout/FulfillmentChoice.tsx",
  "src/features/checkout/fulfillment.ts",
  "src/features/checkout/PaymentFields.tsx",
  "src/features/checkout/IyzicoCheckout.tsx",
  "src/features/checkout/IyzicoCheckout.web.tsx",
  "src/features/checkout/iyzico.ts",
  "src/features/checkout/PaymentFailedScreen.tsx",
  "src/features/checkout/pnr.ts",
  "src/features/checkout/present.ts",
  "app/checkout.tsx",
  "app/confirmation.tsx",
  "src/features/booking/BookingScreen.tsx",
];
for (const file of checkoutFiles) {
  assert(!/#[0-9A-Fa-f]{3,8}/.test(source(file)), `${file} içine sabit renk yazıldı.`);
}

const api = source("src/features/checkout/api.ts");
const screen = source("src/features/checkout/CheckoutScreen.tsx");
const preview = source("src/features/checkout/CardPreview.tsx");
const extras = source("src/features/checkout/ExtraPackages.tsx");
const confirmation = source("src/features/checkout/ConfirmationScreen.tsx");
const booking = source("src/features/booking/BookingScreen.tsx");
const schema = source("supabase/migrations/20251216120000_schema.sql");
const bookingsTable = schema.slice(schema.indexOf("create table public.bookings"), schema.indexOf("create table public.favorites"));

assert(api.includes("create_booking"), "Rezervasyon sunucu fonksiyonuna gitmiyor.");
assert(api.includes("p_otp_ticket"), "Rezervasyon doğrulama bileti taşımıyor.");
assert(api.includes("pnr"), "Rezervasyon kodu üretilmiyor.");
assert(!api.includes("./card"), "Ödeme kaydı kart modülünü içeri alıyor.");
assert(!/card_number|cvv|pan|cvc|expiry|holder/.test(api), "Ödeme kaydı kart alanı taşıyor.");
assert(screen.includes("initializeIyzicoCheckout") && screen.includes("IyzicoCheckout"), "iyzico ödeme formu bağlanmadı.");
assert(!screen.includes("IYZICO_API_KEY") && !screen.includes("IYZICO_SECRET_KEY"), "iyzico anahtarı ödeme ekranına yazıldı.");
const pay = screen.slice(screen.indexOf("async function pay"), screen.indexOf("async function confirmPay"));
assert(pay.includes("startAccountOtp") && pay.includes("rentalAccepted"), "Ödeme doğrulaması kiralama onayından sonra istenmiyor.");
const confirmPay = screen.slice(screen.indexOf("async function confirmPay"));
assert(confirmPay.includes("verifyAccountOtp") && confirmPay.includes("createBooking(") && confirmPay.includes("initializeIyzicoCheckout"), "Ödeme doğrulaması rezervasyona bağlanmadı.");
assert(source("src/features/checkout/iyzico.ts").includes("rezervasyon_id") && !source("src/features/checkout/iyzico.ts").includes("totalAmount"), "Ödeme başlatma tutarı istemciden alıyor.");
assert(source("scripts/iyzico-payments.mjs").includes("checkoutFormInitialize") && source("scripts/iyzico-payments.mjs").includes("checkoutForm.retrieve"), "iyzico resmi çağrıları yok.");
assert(source("scripts/iyzico-payments.mjs").includes("booking.total_amount") && source("scripts/gateway.mjs").includes("/api/payments/iyzico/initialize"), "Tutar veritabanından okunmuyor.");
assert(source("supabase/migrations/20251228210000_iyzico_checkout.sql").includes("payment_logs"), "Ödeme kaydı tablosu yok.");
assert(screen.includes("licenseAllowsRental"), "Ödeme ehliyet kapısından geçmiyor.");
assert(screen.includes("extras"), "Ek paketler kayda gitmiyor.");
assert(screen.includes("FulfillmentChoice") && screen.includes("fulfillment"), "Teslim seçeneği ödemeye bağlanmadı.");
assert(source("src/features/checkout/fulfillment.ts").includes("Gel al") && source("src/features/checkout/fulfillment.ts").includes("Ayağına gelsin"), "Gel-al ve adrese teslim seçenekleri yok.");
const bookingCall = screen.slice(screen.indexOf("createBooking("), screen.indexOf("createBooking(") + 320);
assert(!/cvv|number|holder|expiry/.test(bookingCall), "Kart alanları rezervasyon çağrısına girdi.");
assert(preview.includes("rotateY"), "Kart önizlemesi düz kaldı.");
assert(preview.includes("BlurView"), "Kart önizlemesinde cam efekti yok.");
const extraData = source("src/features/checkout/extras.ts");
assert(extraData.includes("Tam Kasko Güvencesi") && extraData.includes("Ek Sürücü") && extraData.includes("Bebek Koltuğu"), "Ek paketler eksik.");
assert(extras.includes("EXTRAS.map"), "Ek paketler ekranda listelenmiyor.");
assert(screen.includes("<RequireAuth>"), "Ödeme ekranı oturumsuz açılıyor.");
assert(screen.includes("Ödemeyi onayla"), "Ödeme onayı yok.");
assert(screen.includes("CheckoutSkeleton"), "Özet yüklenirken iskelet yok.");
assert(confirmation.includes("Ana sayfaya dön"), "Onay ana sayfaya dönmüyor.");
assert(confirmation.includes("withTiming"), "Onay animasyonsuz.");
assert(confirmation.includes("Kart bilgin saklanmadı."), "Simülasyon uyarısı yok.");
assert(booking.includes('pathname: "/checkout"'), "Tarih adımı ödemeye geçmiyor.");
assert(booking.includes("Ödemeye geç"), "Ödemeye geç düğmesi yok.");
assert(!/card|cvv|pan|expiry/i.test(bookingsTable), "Rezervasyon tablosuna kart kolonu eklenmiş.");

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

const CLIO = "10000000-0000-4000-8000-000000000002";
const USER_A = "20000000-0000-4000-8000-00000000000a";
const USER_SQL = "20000000-0000-4000-8000-00000000007a";
const TEST_PNR = "DP-ZZZZZZ";

async function verifyDatabase() {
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
    const columns = await client.query<{ column_name: string }>(
      `select column_name from information_schema.columns
       where table_schema = 'public' and table_name = 'bookings'`,
    );
    const names = columns.rows.map((row) => row.column_name);
    assert(names.includes("pnr") && names.includes("status") && names.includes("total_amount"), "Rezervasyon kolonları eksik.");
    assert(!names.some((name) => /card|cvv|pan|cvc|expiry|holder/i.test(name)), "Veritabanında kart kolonu var.");

    await client.query("begin");
    await client.query("delete from auth.users where id = $1", [USER_SQL]);
    await client.query("insert into auth.users (id, email) values ($1, $2)", [USER_SQL, "faz7-sql@drivepulse.test"]);
    await client.query(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status, pnr)
       values ($1, $2, '2028-05-01T07:00:00Z', '2028-05-03T07:00:00Z', 4070, 'active', 'DP-AAAAAA')`,
      [USER_SQL, CLIO],
    );
    const active = await client.query<{ status: string }>("select status from public.bookings where pnr = 'DP-AAAAAA'");
    assert(active.rows[0]?.status === "active", "Açık rezervasyon active değil.");
    let duplicated = false;
    try {
      await client.query(
        `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status, pnr)
         values ($1, $2, '2028-06-01T07:00:00Z', '2028-06-03T07:00:00Z', 4070, 'active', 'DP-AAAAAA')`,
        [USER_SQL, CLIO],
      );
    } catch (error) {
      duplicated = typeof error === "object" && error != null && "code" in error && error.code === "23505";
    }
    assert(duplicated, "Aynı rezervasyon kodu iki kez yazılabildi.");
    await client.query("rollback");
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  }

  try {
    await client.query(
      `insert into auth.users (id, email) values ($1, $2)
       on conflict (id) do nothing`,
      [USER_A, "faz7-a@drivepulse.test"],
    );
    await client.query(
      `insert into public.profiles (id, license_status, license_serial, license_expires_on)
       values ($1, 'valid', 'AA123456', '2030-08-15')
       on conflict (id) do update
       set license_status = 'valid', license_serial = 'AA123456', license_expires_on = '2030-08-15'`,
      [USER_A],
    );
    await client.query("delete from public.bookings where pnr = $1", [TEST_PNR]);

    const url = env.EXPO_PUBLIC_SUPABASE_URL!;
    const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
    const poisoned = await rest(url, anonKey, runtime.tokens.userA, "bookings", "POST", {
      user_id: USER_A,
      car_id: CLIO,
      starts_at: "2028-04-04T07:00:00.000Z",
      ends_at: "2028-04-06T07:00:00.000Z",
      total_amount: 4990,
      status: "active",
      pnr: TEST_PNR,
      card_number: "not-stored",
    });
    assert(poisoned.status >= 400, "Kart kolonu API tarafından kabul edildi.");

    const anonInsert = await rest(url, anonKey, anonKey, "bookings", "POST", {
      user_id: USER_A,
      car_id: CLIO,
      starts_at: "2028-04-04T07:00:00.000Z",
      ends_at: "2028-04-06T07:00:00.000Z",
      total_amount: 4990,
      status: "active",
      pnr: TEST_PNR,
    });
    assert(anonInsert.status === 401 || anonInsert.status === 403, "Anonim kullanıcı rezervasyon yazdı.");

    const created = await rest(url, anonKey, runtime.tokens.userA, "bookings", "POST", {
      user_id: USER_A,
      car_id: CLIO,
      starts_at: "2028-04-04T07:00:00.000Z",
      ends_at: "2028-04-06T07:00:00.000Z",
      total_amount: 4990,
      status: "active",
      pnr: TEST_PNR,
    });
    assert(created.status === 401 || created.status === 403, `Doğrudan rezervasyon yazması açık kaldı: ${created.status}`);
    await client.query(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status, pnr)
       values ($1, $2, '2028-04-04T07:00:00.000Z', '2028-04-06T07:00:00.000Z', 4070, 'active', $3)`,
      [USER_A, CLIO, TEST_PNR],
    );

    const hidden = await rest(url, anonKey, runtime.tokens.userB, `bookings?pnr=eq.${TEST_PNR}&select=id,pnr,status`, "GET");
    assert(hidden.status === 200 && Array.isArray(hidden.body) && hidden.body.length === 0, "Başka kullanıcı rezervasyonu gördü.");
    const own = await rest(url, anonKey, runtime.tokens.userA, `bookings?pnr=eq.${TEST_PNR}&select=id,pnr,status,total_amount`, "GET");
    assert(own.status === 200 && Array.isArray(own.body) && own.body.length === 1, "Sahip kendi rezervasyonunu göremedi.");
  } finally {
    await client.query("delete from public.bookings where pnr = $1", [TEST_PNR]).catch(() => {});
    await client.end();
  }
}

verifyDatabase()
  .then(() => {
    console.log("PASS faz 7 özet, iyzico ödeme formu ve rezervasyon");
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
