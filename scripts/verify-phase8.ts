import fs from "node:fs";
import { register } from "node:module";
import path from "node:path";

import pg from "pg";

register("./ts-resolve-hook.mjs", import.meta.url);

const { migrateOnly } = await import("./local-db.mjs");
const { fieldMessages } = await import("../src/features/auth/schemas.ts");
const {
  createProfileSchema,
  formatLicenseDate,
  formatLicenseDateInput,
  licenseStatusFor,
  normalizeLicenseSerial,
  parseLicenseDate,
  parseProfile,
  profilePatch,
} = await import("../src/features/account/profile.ts");
const { profileFailure, PROFILE_AUTH, PROFILE_SAVE_ERROR } = await import("../src/features/account/errors.ts");
const { parseLicenseDocument, parseLicenseJpeg, parseLicensePhotoDraft } = await import("../src/features/account/licensePhoto.ts");
const { isValidTcKimlik, maskTcKimlik } = await import("../src/features/kps/tcKimlik.ts");
const { MOCK_REJECT_BELGE_NO, verifyMock } = await import("../src/features/kps/service.ts");
const { jpegByteLength } = await import("../src/features/vision/image.ts");
const { parseMechanicContext } = await import("../src/features/diagnostics/context.ts");
const { assembleDiagnostics, serviceLabel, urgencyLevel } = await import("../src/features/diagnostics/history.ts");
const { diagnosticFailure, DIAGNOSTICS_AUTH } = await import("../src/features/diagnostics/errors.ts");
const { safeNext } = await import("../src/features/auth/redirect.ts");
const { CANCEL_FAILED, CANCEL_REJECTED, cancelFailure, TRIPS_AUTH } = await import("../src/features/trips/errors.ts");
const {
  assembleTrips,
  canCancel,
  canOpenMechanic,
  decorateTrip,
  formatPsiParam,
  MECHANIC_SHORTCUT,
  mechanicRoute,
  tripPhase,
  tripsComplete,
  tripsForTab,
} = await import("../src/features/trips/model.ts");

const { Client } = pg;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const today = "2026-12-16";
const schema = createProfileSchema(today);
const profile = schema.safeParse({
  fullName: " Ayşe Yılmaz ",
  phone: "0532 111 22 33",
  tcKimlikNo: "10000000146",
  licenseSerial: "iş 123456",
  licenseExpiresOn: "15.08.2030",
  emergencyName: "Mehmet Yılmaz",
  emergencyPhone: "5320001122",
});
assert(profile.success, "Geçerli profil reddedildi.");
if (profile.success) {
  assert(profile.data.fullName === "Ayşe Yılmaz", "Ad soyad kırpılmadı.");
  assert(profile.data.phone === "5321112233", "Telefon normalize edilmedi.");
  assert(profile.data.tcKimlikNo === "10000000146", "T.C. kimlik no yazılmadı.");
  assert(profile.data.licenseSerial === "İŞ123456", "Ehliyet seri no Türkçe büyütülmedi.");
  assert(profile.data.licenseExpiresOn === "2030-08-15", "Ehliyet tarihi çözülmedi.");
  assert(profile.data.emergencyPhone === "5320001122", "Acil durum telefonu normalize edilmedi.");
  const patch = profilePatch(profile.data, today);
  assert(patch.license_status === "pending" && patch.license_serial === "İŞ123456", "Geçerli ehliyet incelemede yazılmadı.");
}

assert(formatLicenseDateInput("15.08.2030") === "15.08.2030", "Hazır tarih bozuldu.");
assert(formatLicenseDate("2030-08-15") === "15.08.2030", "Kayıtlı tarih gösterilemedi.");
assert(normalizeLicenseSerial(" aa 123456 ") === "AA123456", "Seri no boşluksuz yazılmadı.");
assert(parseLicenseDate("29.02.2028") === "2028-02-29", "Artık yıl günü reddedildi.");
assert(parseLicenseDate("29.02.2027") === null, "Artık olmayan gün kabul edildi.");
assert(parseLicenseDate("31.04.2030") === null, "Kısa ayın fazla günü kabul edildi.");
assert(licenseStatusFor("2020-01-01", today) === "expired", "Süresi dolmuş ehliyet geçerli sayıldı.");
assert(licenseStatusFor(today, today) === "valid", "Bugün biten ehliyet erken düştü.");

const expired = schema.safeParse({
  fullName: "Ayşe Yılmaz",
  phone: "5321112233",
  tcKimlikNo: "10000000146",
  licenseSerial: "AA123456",
  licenseExpiresOn: "01.01.2020",
  emergencyName: "Mehmet Yılmaz",
  emergencyPhone: "5320001122",
});
assert(expired.success, "Geçmiş ehliyet tarihi forma giremedi.");
if (expired.success) {
  assert(profilePatch(expired.data, today).license_status === "expired", "Geçmiş tarih expired olmadı.");
}

const far = schema.safeParse({
  fullName: "Ayşe Yılmaz",
  phone: "5321112233",
  tcKimlikNo: "10000000146",
  licenseSerial: "AA123456",
  licenseExpiresOn: "01.01.2060",
  emergencyName: "Mehmet Yılmaz",
  emergencyPhone: "5320001122",
});
assert(!far.success, "30 yıldan uzak ehliyet kabul edildi.");
const badPhone = schema.safeParse({
  fullName: "Ayşe Yılmaz",
  phone: "123",
  tcKimlikNo: "10000000146",
  licenseSerial: "AA123456",
  licenseExpiresOn: "15.08.2030",
  emergencyName: "Mehmet Yılmaz",
  emergencyPhone: "5320001122",
});
assert(!badPhone.success, "Kısa telefon kabul edildi.");
if (!badPhone.success) {
  assert(Boolean(fieldMessages(badPhone.error, ["phone"]).phone), "Telefon hatası alana yazılmadı.");
}
assert(parseProfile({
  full_name: "Ayşe Yılmaz",
  phone: "5321112233",
  license_status: "valid",
  license_serial: "AA123456",
  license_expires_on: "2030-08-15",
  emergency_contact_name: "Mehmet Yılmaz",
  emergency_contact_phone: "5320001122",
})?.licenseStatus === "valid", "Profil satırı okunmadı.");
assert(parseProfile({ license_status: "nope" }) === null, "Bozuk profil satırı sessizce geçti.");
assert(profileFailure({ code: "PGRST301", message: "jwt" }, PROFILE_SAVE_ERROR) === PROFILE_AUTH, "Profil oturum hatası yazılmadı.");
assert(isValidTcKimlik("10000000146"), "Geçerli T.C. algoritması reddedildi.");
assert(!isValidTcKimlik("12345678901"), "Bozuk T.C. kabul edildi.");
assert(maskTcKimlik("10000000146") === "100******46", "T.C. maskelenmedi.");
assert(verifyMock({ tcKimlikNo: "10000000146", belgeNo: "AA123456" }).status === "VERIFIED", "Mock doğru senaryo doğrulanmadı.");
assert(verifyMock({ tcKimlikNo: "10000000146", belgeNo: MOCK_REJECT_BELGE_NO }).status === "REJECTED", "Mock red senaryosu çalışmadı.");
assert(verifyMock({ tcKimlikNo: "12345678901", belgeNo: "AA123456" }).status === "REJECTED", "Bozuk T.C. mock doğrulamadan geçti.");
const TINY_JPEG =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
assert(parseLicenseJpeg({ base64: TINY_JPEG, width: 1, height: 1 })?.byteLength === jpegByteLength(TINY_JPEG), "Ehliyet JPEG kabul edilmedi.");
assert(parseLicenseJpeg({ base64: "aaaa", width: 1, height: 1 }) === null, "Bozuk ehliyet görseli geçti.");
assert(
  parseLicenseDocument({
    user_id: "20000000-0000-4000-8000-00000000000a",
    mime_type: "image/jpeg",
    byte_length: jpegByteLength(TINY_JPEG),
    image_base64: TINY_JPEG,
  })?.previewUri.startsWith("data:image/jpeg;base64,"),
  "Ehliyet belgesi önizlemeye dönmedi.",
);

const now = new Date("2026-12-16T12:00:00.000Z");
const renting = {
  id: "10000000-0000-4000-8000-000000000101",
  carId: "10000000-0000-4000-8000-000000000002",
  brand: "Renault",
  model: "Clio",
  psi: 32,
  imageUrl: null,
  pnr: "DP-F8RENT",
  startsAt: new Date("2026-12-16T08:00:00.000Z"),
  endsAt: new Date("2026-12-18T12:00:00.000Z"),
  total: 4070,
  status: "active" as const,
};
const upcoming = {
  ...renting,
  id: "10000000-0000-4000-8000-000000000102",
  pnr: "DP-F8PLAN",
  startsAt: new Date("2026-12-20T08:00:00.000Z"),
  endsAt: new Date("2026-12-22T08:00:00.000Z"),
};
const ended = {
  ...renting,
  id: "10000000-0000-4000-8000-000000000103",
  startsAt: new Date("2026-12-10T08:00:00.000Z"),
  endsAt: new Date("2026-12-12T08:00:00.000Z"),
};
const completed = { ...upcoming, id: "10000000-0000-4000-8000-000000000104", status: "completed" as const };
const cancelled = { ...upcoming, id: "10000000-0000-4000-8000-000000000105", status: "cancelled" as const };

assert(tripPhase(renting, now) === "renting" && canOpenMechanic("renting") && !canCancel("renting"), "Aktif kiralama tercümana açılmadı.");
assert(tripPhase(upcoming, now) === "upcoming" && canCancel("upcoming") && !canOpenMechanic("upcoming"), "Başlamayan kiralama iptale kapanmadı.");
assert(tripPhase({ ...renting, startsAt: now }, now) === "renting", "Tam şimdi başlayan kiralama gelecekte sayıldı.");
assert(tripPhase(ended, now) === "ended" && !canCancel("ended"), "Süresi dolan kiralama aktif kaldı.");
assert(tripPhase(completed, now) === "completed", "Tamamlanan kayıt aktif sekmede.");
assert(tripPhase(cancelled, now) === "cancelled", "İptal kaydı başka sekmeye düştü.");

const decorated = [ended, upcoming, renting, completed, cancelled].map((trip) => decorateTrip(trip, now));
const active = tripsForTab(decorated, "active").map((trip) => trip.id);
assert(active[0] === renting.id && active[1] === upcoming.id && active.length === 2, "Aktif sekme sırası hatalı.");
assert(tripsForTab(decorated, "past").every((trip) => trip.id === ended.id || trip.id === completed.id), "Geçmiş sekme karıştı.");
assert(tripsForTab(decorated, "cancelled").length === 1, "İptal sekmesi eksik.");

const route = mechanicRoute(renting);
assert(route.pathname === "/ai-mechanic", "Tercüman yolu hatalı.");
assert(route.params.brand === "Renault" && route.params.model === "Clio" && route.params.psi === "32", "Marka, model veya PSI aktarılmadı.");
assert(route.params.carId === renting.carId && route.params.bookingId === renting.id, "Araç veya rezervasyon kimliği aktarılmadı.");
assert(formatPsiParam(32.5) === "32.5", "Ondalık PSI aktarımı hatalı.");
assert(
  parseMechanicContext(route.params)?.psi === 32 && parseMechanicContext({ ...route.params, psi: "10" }) === null,
  "Tercüman bağlamı okunmadı.",
);
assert(parseMechanicContext({ ...route.params, brand: "  Renault  " })?.brand === "Renault", "Marka kırpılmadı.");

const bookings = [
  {
    id: renting.id,
    car_id: renting.carId,
    starts_at: renting.startsAt.toISOString(),
    ends_at: renting.endsAt.toISOString(),
    total_amount: "4070.00",
    status: "active",
    pnr: renting.pnr,
  },
];
const cars = [
  {
    id: renting.carId,
    brand: "Renault",
    model: "Clio",
    recommended_tire_pressure_psi: "32.0",
    image_urls: [" https://images.example/clio.jpg "],
  },
];
const assembled = assembleTrips(bookings, cars);
assert(tripsComplete(bookings, assembled) && assembled[0]?.psi === 32 && assembled[0].imageUrl === "https://images.example/clio.jpg", "Rezervasyon satırı araca bağlanmadı.");
assert(!tripsComplete([{ id: "bozuk" }], assembleTrips([{ id: "bozuk" }], [])), "Bozuk rezervasyon listeyi doldurdu.");

const older = "30000000-0000-4000-8000-000000000081";
const newer = "30000000-0000-4000-8000-000000000082";
const history = assembleDiagnostics(
  [
    {
      id: older,
      car_id: renting.carId,
      media_kind: "audio",
      light_name: "Motor",
      urgency: "medium",
      explanation: "Motor arıza ışığı yanıyor.",
      immediate_action: "Sürüşe devam etme.",
      needed_service_type: "mechanic",
      created_at: "2026-01-01T09:00:00.000Z",
    },
    {
      id: newer,
      car_id: null,
      media_kind: "image",
      light_name: "Lastik",
      urgency: "critical",
      explanation: "Lastik basıncı düşük.",
      immediate_action: "Hemen dur.",
      needed_service_type: "tire_shop",
      created_at: "2026-06-01T09:00:00.000Z",
    },
  ],
  [{ id: renting.carId, brand: "Renault", model: "Clio" }],
);
assert(history?.[0]?.id === newer && history[0].brand === null && history[1]?.brand === "Renault", "Teşhis geçmişi yeniden eskiye dizilmedi.");
assert(urgencyLevel("low") === "safe" && urgencyLevel("medium") === "caution" && urgencyLevel("critical") === "stop", "Aciliyet rengi hatalı.");
assert(serviceLabel("tire_shop") === "Lastikçi", "Servis adı çevrilmedi.");
assert(assembleDiagnostics([{ id: "nope" }], []) === null, "Bozuk teşhis satırı listeye girdi.");
assert(diagnosticFailure({ code: "42501", message: "row-level security" }) === DIAGNOSTICS_AUTH, "Teşhis yetki mesajı hatalı.");
assert(cancelFailure({ code: "42501", message: "booking_already_started" }) === CANCEL_REJECTED, "Başlamış iptal mesajı hatalı.");
assert(cancelFailure({ code: "42501", message: "booking_fields_locked" }) === CANCEL_REJECTED, "Kilitli alan mesajı hatalı.");
assert(cancelFailure({ code: "PGRST116", message: "no rows" }) === CANCEL_REJECTED, "Eşleşmeyen iptal ağ hatası gibi göründü.");
assert(cancelFailure({ code: "23503", message: "other" }) === CANCEL_FAILED, "Bilinmeyen iptal hatası yutuldu.");
assert(cancelFailure({ code: "PGRST301", message: "jwt" }) === TRIPS_AUTH, "İptalde oturum hatası yazılmadı.");
assert(safeNext("/bookings") === "/bookings" && safeNext("/profile") === "/profile" && safeNext("/diagnostics") === "/diagnostics", "Hesap yolları kapandı.");
assert(MECHANIC_SHORTCUT === "Bu araç için AI Arıza Tercümanını başlat", "Tercüman kısayol metni değişti.");

const root = process.cwd();
function source(relative: string) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

const files = [
  "app/profile.tsx",
  "app/bookings.tsx",
  "app/diagnostics.tsx",
  "app/ai-mechanic.tsx",
  "src/features/account/ProfileScreen.tsx",
  "src/features/account/LicensePhotoField.tsx",
  "src/features/account/api.ts",
  "src/features/admin/AdminLicensesScreen.tsx",
  "src/features/trips/BookingsScreen.tsx",
  "src/features/trips/TripCard.tsx",
  "src/features/trips/api.ts",
  "src/features/diagnostics/HistoryScreen.tsx",
  "src/features/diagnostics/api.ts",
  "src/features/auth/AccountPanel.tsx",
];
for (const file of files) {
  assert(!/#[0-9A-Fa-f]{3,8}/.test(source(file)), `${file} içine sabit renk yazıldı.`);
}
const bookingsScreen = source("src/features/trips/BookingsScreen.tsx");
const historyScreen = source("src/features/diagnostics/HistoryScreen.tsx");
const tripCard = source("src/features/trips/TripCard.tsx");
const profileScreen = source("src/features/account/ProfileScreen.tsx");
const mechanic = source("app/ai-mechanic.tsx");
const account = source("src/features/auth/AccountPanel.tsx");
const migration = source("supabase/migrations/20251216170000_account_booking_guard.sql");
assert(bookingsScreen.includes("FlashList") && !bookingsScreen.includes("ScrollView"), "Rezervasyon listesi sanallaştırılmadı.");
assert(historyScreen.includes("FlashList") && !historyScreen.includes("ScrollView"), "Teşhis listesi sanallaştırılmadı.");
assert(tripCard.includes("MECHANIC_SHORTCUT") && tripCard.includes("cachePolicy=\"memory-disk\""), "Aktif kart kısayolu veya görsel önbelleği eksik.");
assert(tripCard.includes("canCancel") && tripCard.includes("İptali onayla"), "İptal onayı eksik.");
assert(profileScreen.includes("createProfileSchema") && profileScreen.includes("Profili kaydet"), "Profil Zod onayından geçmiyor.");
assert(profileScreen.includes("LicensePhotoField") && profileScreen.includes("compressLicensePhoto"), "Profilde ehliyet fotoğrafı yüklenmiyor.");
assert(profileScreen.includes("tcKimlikNo") && profileScreen.includes("verifyOwnLicense"), "Profilde T.C. veya KPS doğrulaması yok.");
assert(source("src/features/admin/AdminLicensesScreen.tsx").includes("KPS ile Tekrar Doğrula") && source("src/features/admin/AdminLicensesScreen.tsx").includes("KpsBadge"), "Yönetici KPS rozeti veya tekrar doğrulama yok.");
assert(!source("src/features/kps/api.ts").includes("KPS_PASSWORD") && !source("src/features/account/ProfileScreen.tsx").includes("KPS_PASSWORD"), "KPS parolası istemciye sızdı.");
assert(parseLicensePhotoDraft({ uri: `data:image/jpeg;base64,${TINY_JPEG}`, width: 0, height: 0, mimeType: "image/jpeg" })?.uri.startsWith("data:image/jpeg"), "Web ehliyet seçimi reddedildi.");
assert(source("src/features/account/LicensePhotoField.tsx").includes("cachePolicy=\"memory-disk\""), "Ehliyet fotoğrafı önbelleksiz.");
assert(source("src/features/admin/AdminLicensesScreen.tsx").includes("licensePhotoUri") && source("src/features/admin/AdminLicensesScreen.tsx").includes("FlashList"), "Yönetici ehliyet fotoğrafını görmüyor.");
assert(source("supabase/migrations/20251222180000_license_photo.sql").includes("license_documents_select_own"), "Ehliyet fotoğrafı satır kilidi yok.");
assert(mechanic.includes("parseMechanicContext") && mechanic.includes("formatPsiValue"), "Tercüman aracı ekranda göstermiyor.");
assert(account.includes('"/profile"') && account.includes('"/bookings"') && account.includes('"/diagnostics"') && account.includes('"/host"'), "Hesap kısayolları eksik.");
assert(source("app/bookings.tsx").includes("RequireAuth") && source("app/profile.tsx").includes("RequireAuth"), "Hesap ekranları oturumsuz açılıyor.");
assert(migration.includes("booking_already_started") && migration.includes("booking_fields_locked"), "İptal kilidi migrasyonda yok.");
assert(migration.includes("old.starts_at <= now()"), "Başlamış kiralama veritabanında iptale açık.");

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
const DIAG_OLD = "30000000-0000-4000-8000-000000000081";
const DIAG_NEW = "30000000-0000-4000-8000-000000000082";

async function expectLocked(client: pg.Client, sql: string, params: unknown[], token: string) {
  await client.query("savepoint phase8");
  try {
    await client.query(sql, params);
    throw new Error(`${token} oluşmadı`);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === `${token} oluşmadı`) {
      await client.query("rollback to savepoint phase8");
      throw error;
    }
    await client.query("rollback to savepoint phase8");
    assert(message.includes(token), `${token} yerine: ${message}`);
  }
}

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
  let profileBackup: Record<string, unknown> | null = null;
  try {
    await client.query("begin");
    await client.query(
      `insert into auth.users (id, email) values ($1, $2), ($3, $4) on conflict (id) do nothing`,
      [USER_A, "faz8-a@drivepulse.test", USER_B, "faz8-b@drivepulse.test"],
    );
    await client.query(
      `insert into public.profiles (id) values ($1), ($2) on conflict (id) do nothing`,
      [USER_A, USER_B],
    );
    const freeWindow = `not exists (
         select 1 from public.bookings b
         where b.car_id = c.id
           and b.status = 'active'
           and (
             tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(now() - interval '3 hours', now() + interval '2 days', '[)')
             or tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(now() + interval '4 days', now() + interval '6 days', '[)')
             or tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(now() + interval '8 days', now() + interval '9 days', '[)')
             or tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(timestamptz '2029-11-04 10:00:00+00', timestamptz '2029-11-06 10:00:00+00', '[)')
           )
       )`;
    const freeCar = await client.query<{ id: string }>(
      `select id from public.cars c where ${freeWindow} order by id limit 1`,
    );
    const carId = freeCar.rows[0]?.id;
    assert(carId, "Başlamış kiralama için boş araç kalmadı.");
    await client.query(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status, pnr)
       values
         ($1, $2, now() + interval '4 days', now() + interval '6 days', 1800, 'active', 'DP-F8FUTR'),
         ($1, $2, now() + interval '8 days', now() + interval '9 days', 900, 'active', 'DP-F8NEXT'),
         ($1, $2, now() - interval '2 hours', now() + interval '1 day', 2200, 'active', 'DP-F8RENT'),
         ($1, $2, now() - interval '20 days', now() - interval '18 days', 700, 'completed', 'DP-F8PAST')`,
      [USER_A, carId],
    );
    await expectLocked(
      client,
      `update public.bookings
       set starts_at = now() + interval '30 days', status = 'cancelled'
       where pnr = 'DP-F8FUTR'`,
      [],
      "booking_fields_locked",
    );
    await expectLocked(client, `update public.bookings set total_amount = 1 where pnr = 'DP-F8FUTR'`, [], "booking_fields_locked");
    await expectLocked(client, `update public.bookings set status = 'cancelled' where pnr = 'DP-F8RENT'`, [], "booking_already_started");
    await expectLocked(client, `update public.bookings set status = 'cancelled' where pnr = 'DP-F8PAST'`, [], "booking_status_locked");
    await expectLocked(client, `update public.profiles set license_serial = 'aa123456' where id = $1`, [USER_A], "profiles_license_serial_shape");
    const cancelled = await client.query<{ status: string }>(
      `update public.bookings set status = 'cancelled' where pnr = 'DP-F8NEXT' returning status`,
    );
    assert(cancelled.rows[0]?.status === "cancelled", "Başlamamış kiralama iptal edilmedi.");
    const untouched = await client.query<{ status: string }>(`select status from public.bookings where pnr = 'DP-F8FUTR'`);
    assert(untouched.rows[0]?.status === "active", "Kilitlenen rezervasyonun durumu değişti.");
    await client.query("rollback");

    const existing = await client.query<Record<string, unknown>>(
      `select full_name, phone, license_status, license_serial, license_expires_on, emergency_contact_name, emergency_contact_phone
       from public.profiles where id = $1`,
      [USER_A],
    );
    profileBackup = existing.rows[0] ?? null;
    await client.query(`insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing`, [USER_A, "faz8-a@drivepulse.test"]);
    await client.query(`insert into public.profiles (id) values ($1) on conflict (id) do nothing`, [USER_A]);
    await client.query(`insert into auth.users (id, email) values ($1, $2) on conflict (id) do nothing`, [USER_B, "faz8-b@drivepulse.test"]);

    const openCar = await client.query<{ id: string; brand: string; model: string; recommended_tire_pressure_psi: string }>(
      `select id, brand, model, recommended_tire_pressure_psi::text
       from public.cars c
       where ${freeWindow}
       order by id
       limit 1`,
    );
    const liveCar = openCar.rows[0];
    assert(liveCar, "Canlı rezervasyon için boş araç kalmadı.");
    await client.query("delete from public.bookings where pnr in ('DP-F8BUSY', 'DP-F8PLAN')");
    await client.query("delete from public.ai_diagnostics where id in ($1, $2)", [DIAG_OLD, DIAG_NEW]);
    const inserted = await client.query<{ id: string; pnr: string }>(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status, pnr)
       values
         ($1, $2, now() - interval '2 hours', now() + interval '1 day', 2200, 'active', 'DP-F8BUSY'),
         ($1, $2, timestamptz '2029-11-04 10:00:00+00', timestamptz '2029-11-06 10:00:00+00', 1800, 'active', 'DP-F8PLAN')
       returning id, pnr`,
      [USER_A, liveCar.id],
    );
    const busy = inserted.rows.find((row) => row.pnr === "DP-F8BUSY");
    const plan = inserted.rows.find((row) => row.pnr === "DP-F8PLAN");
    assert(busy && plan, "Doğrulama rezervasyonları yazılamadı.");

    const url = env.EXPO_PUBLIC_SUPABASE_URL!;
    const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
    const poisoned = await rest(url, anonKey, runtime.tokens.userA, `bookings?id=eq.${plan.id}`, "PATCH", { total_amount: 1 });
    assert(poisoned.status >= 400, "Tutar değişikliği kabul edildi.");
    const early = await rest(url, anonKey, runtime.tokens.userA, `bookings?id=eq.${busy.id}`, "PATCH", { status: "cancelled" });
    assert(early.status >= 400, "Başlamış kiralama API üzerinden iptal edildi.");
    const hiddenCancel = await rest(url, anonKey, runtime.tokens.userB, `bookings?id=eq.${plan.id}`, "PATCH", { status: "cancelled" });
    const hiddenRows = Array.isArray(hiddenCancel.body) ? hiddenCancel.body.length : hiddenCancel.status;
    assert(hiddenCancel.status >= 400 || hiddenRows === 0, "Başka kullanıcı rezervasyonu iptal etti.");
    const cancelledRest = await rest(url, anonKey, runtime.tokens.userA, `bookings?id=eq.${plan.id}`, "PATCH", { status: "cancelled" });
    assert(cancelledRest.status === 200, `Başlamamış kiralama iptal edilmedi: ${cancelledRest.status} ${JSON.stringify(cancelledRest.body)}`);
    const cancelledBody = Array.isArray(cancelledRest.body) ? cancelledRest.body[0] : cancelledRest.body;
    assert(
      cancelledBody && typeof cancelledBody === "object" && (cancelledBody as { status?: string }).status === "cancelled",
      "İptal yanıtı cancelled değil.",
    );

    const ownBookings = await rest(
      url,
      anonKey,
      runtime.tokens.userA,
      "bookings?select=id,car_id,starts_at,ends_at,total_amount,status,pnr&pnr=in.(DP-F8BUSY,DP-F8PLAN)",
      "GET",
    );
    const ownCars = await rest(
      url,
      anonKey,
      runtime.tokens.userA,
      `cars?select=id,brand,model,recommended_tire_pressure_psi,image_urls&id=eq.${liveCar.id}`,
      "GET",
    );
    assert(ownBookings.status === 200 && ownCars.status === 200, "Rezervasyon listesi okunamadı.");
    const liveTrips = assembleTrips(ownBookings.body, ownCars.body);
    assert(tripsComplete(ownBookings.body, liveTrips) && liveTrips.length === 2, "API rezervasyonları ayrıştırılamadı.");
    const liveNow = new Date();
    const busyTrip = liveTrips.find((trip) => trip.pnr === "DP-F8BUSY");
    const planTrip = liveTrips.find((trip) => trip.pnr === "DP-F8PLAN");
    assert(busyTrip && tripPhase(busyTrip, liveNow) === "renting", "Aktif kiralama kiralamadasın olmadı.");
    assert(busyTrip.brand === liveCar.brand && busyTrip.model === liveCar.model, "Aktif aracın marka modeli gelmedi.");
    assert(busyTrip.psi === Number(liveCar.recommended_tire_pressure_psi), "Aktif aracın PSI değeri gelmedi.");
    assert(planTrip && tripPhase(planTrip, liveNow) === "cancelled", "İptal edilen kayıt iptal sekmesine düşmedi.");
    const stranger = await rest(url, anonKey, runtime.tokens.userB, "bookings?select=id&pnr=eq.DP-F8BUSY", "GET");
    assert(stranger.status === 200 && Array.isArray(stranger.body) && stranger.body.length === 0, "Başka kullanıcı aktif kiralamayı gördü.");

    const saved = await rest(url, anonKey, runtime.tokens.userA, `profiles?id=eq.${USER_A}`, "PATCH", {
      full_name: "Ayşe Yılmaz",
      phone: "5321112233",
      license_serial: "BB123456",
      license_expires_on: "2030-08-15",
      license_status: "valid",
      emergency_contact_name: "Mehmet Yılmaz",
      emergency_contact_phone: "5320001122",
    });
    assert(saved.status === 200, `Profil kaydedilemedi: ${saved.status} ${JSON.stringify(saved.body)}`);
    const savedRow = Array.isArray(saved.body) ? saved.body[0] : saved.body;
    assert(parseProfile(savedRow)?.licenseSerial === "BB123456", "Kaydedilen profil okunamadı.");
    assert(parseProfile(savedRow)?.licenseStatus === "pending", "Kullanıcı ehliyeti kendi kendine geçerli yaptı.");
    const badSerial = await rest(url, anonKey, runtime.tokens.userA, `profiles?id=eq.${USER_A}`, "PATCH", { license_serial: "aa123456" });
    assert(badSerial.status >= 400, "Küçük harfli seri numarası kabul edildi.");
    const forgedKps = await rest(url, anonKey, runtime.tokens.userA, `profiles?id=eq.${USER_A}`, "PATCH", { kps_verification_status: "VERIFIED" });
    const forgedRow = Array.isArray(forgedKps.body) ? forgedKps.body[0] : forgedKps.body;
    assert(
      forgedKps.status >= 400 || (forgedRow && typeof forgedRow === "object" && (forgedRow as { kps_verification_status?: string }).kps_verification_status !== "VERIFIED"),
      "Kullanıcı KPS durumunu kendi doğruladı.",
    );
    const tcSave = await rest(url, anonKey, runtime.tokens.userA, `profiles?id=eq.${USER_A}`, "PATCH", {
      tc_kimlik_no: "10000000146",
      license_serial: "AA123456",
    });
    assert(tcSave.status === 200, `T.C. kimlik kaydedilemedi: ${tcSave.status}`);
    const verified = await fetch(`${url}/functions/v1/verify-license`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${runtime.tokens.userA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    const verifiedBody = (await verified.json()) as { status?: string; maskedTc?: string };
    assert(verified.status === 200 && verifiedBody.status === "VERIFIED", `Mock KPS doğrulaması geçmedi: ${verified.status} ${JSON.stringify(verifiedBody)}`);
    assert(verifiedBody.maskedTc === "100******46", "KPS yanıtı T.C. numarasını maskelemedi.");
    await rest(url, anonKey, runtime.tokens.userA, `profiles?id=eq.${USER_A}`, "PATCH", { license_serial: "XX000000" });
    const rejected = await fetch(`${url}/functions/v1/verify-license`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${runtime.tokens.userA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    const rejectedBody = (await rejected.json()) as { status?: string };
    assert(rejected.status === 200 && rejectedBody.status === "REJECTED", "Mock red belge numarası kabul edildi.");
    const otherProfile = await rest(url, anonKey, runtime.tokens.userB, `profiles?id=eq.${USER_A}&select=phone`, "GET");
    assert(otherProfile.status === 200 && Array.isArray(otherProfile.body) && otherProfile.body.length === 0, "Başka kullanıcı profili gördü.");

    await client.query("delete from public.identity_documents where user_id in ($1, $2)", [USER_A, USER_B]);
    await client.query("delete from public.license_documents where user_id in ($1, $2)", [USER_A, USER_B]);
    const photoBody = {
      user_id: USER_A,
      mime_type: "image/jpeg",
      byte_length: jpegByteLength(TINY_JPEG),
      image_base64: TINY_JPEG,
    };
    const uploaded = await fetch(`${url}/functions/v1/identity-document`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${runtime.tokens.userA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "write", kind: "license_front", mime_type: "image/jpeg", byte_length: photoBody.byte_length, image_base64: photoBody.image_base64 }),
    });
    assert(uploaded.status === 200, `Ehliyet fotoğrafı yazılamadı: ${uploaded.status}`);
    const ownPhoto = await fetch(`${url}/functions/v1/identity-document`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${runtime.tokens.userA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "read", kind: "license_front" }),
    });
    const ownPhotoBody = (await ownPhoto.json()) as { image_base64?: string };
    assert(ownPhoto.status === 200 && typeof ownPhotoBody.image_base64 === "string", "Kullanıcı kendi ehliyet fotoğrafını okuyamadı.");
    const publicPhoto = await rest(url, anonKey, runtime.tokens.userA, `license_documents?user_id=eq.${USER_A}&select=image_base64`, "GET");
    assert(publicPhoto.status >= 400 || (Array.isArray(publicPhoto.body) && publicPhoto.body.every((row) => !("image_base64" in (row as object)))), "Ehliyet görseli açık REST ile okundu.");
    const hiddenPhoto = await fetch(`${url}/functions/v1/identity-document`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${runtime.tokens.userB}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "read", kind: "license_front", user_id: USER_A }),
    });
    assert(hiddenPhoto.status === 403, "Başka kullanıcı ehliyet fotoğrafını gördü.");
    const stolenPhoto = await rest(url, anonKey, runtime.tokens.userB, "license_documents", "POST", photoBody);
    assert(stolenPhoto.status >= 400, "Başka kullanıcı adına ehliyet fotoğrafı yazıldı.");
    const afterPhoto = await rest(url, anonKey, runtime.tokens.userA, `profiles?id=eq.${USER_A}&select=license_status`, "GET");
    const afterPhotoRow = Array.isArray(afterPhoto.body) ? afterPhoto.body[0] : afterPhoto.body;
    assert(afterPhotoRow && typeof afterPhotoRow === "object" && (afterPhotoRow as { license_status?: string }).license_status === "pending", "Fotoğraf yüklenince ehliyet incelemeye düşmedi.");

    await client.query(
      `insert into public.ai_diagnostics (
         id, user_id, car_id, media_kind, media_url, light_name, urgency, explanation, immediate_action, needed_service_type, created_at
       ) values
         ($1, $3, $4, 'audio', 'https://example.test/engine.m4a', 'Motor', 'medium', 'Motor arıza ışığı yanıyor.', 'Sürüşe devam etme.', 'mechanic', '2026-01-01T09:00:00Z'),
         ($2, $3, null, 'image', 'https://example.test/tire.jpg', 'Lastik', 'critical', 'Lastik basıncı düşük.', 'Hemen dur.', 'tire_shop', '2026-06-01T09:00:00Z')`,
      [DIAG_OLD, DIAG_NEW, USER_A, liveCar.id],
    );
    const listed = await rest(
      url,
      anonKey,
      runtime.tokens.userA,
      "ai_diagnostics?select=id,car_id,media_kind,light_name,urgency,explanation,immediate_action,needed_service_type,created_at&id=in.(" +
        `${DIAG_OLD},${DIAG_NEW})&order=created_at.desc`,
      "GET",
    );
    const listedCars = await rest(url, anonKey, runtime.tokens.userA, `cars?select=id,brand,model&id=eq.${liveCar.id}`, "GET");
    const items = assembleDiagnostics(listed.body, listedCars.body);
    assert(listed.status === 200 && items?.[0]?.id === DIAG_NEW && items[1]?.brand === liveCar.brand, "Teşhis geçmişi tarihe göre gelmedi.");
    const hiddenDiagnostics = await rest(url, anonKey, runtime.tokens.userB, `ai_diagnostics?select=id&id=eq.${DIAG_NEW}`, "GET");
    assert(
      hiddenDiagnostics.status === 200 && Array.isArray(hiddenDiagnostics.body) && hiddenDiagnostics.body.length === 0,
      "Başka kullanıcı teşhis kaydını gördü.",
    );
  } finally {
    await client.query("rollback").catch(() => {});
    await client.query("delete from public.bookings where pnr in ('DP-F8BUSY', 'DP-F8PLAN', 'DP-F8FUTR', 'DP-F8NEXT', 'DP-F8RENT', 'DP-F8PAST')").catch(() => {});
    await client.query("delete from public.ai_diagnostics where id in ($1, $2)", [DIAG_OLD, DIAG_NEW]).catch(() => {});
    await client.query("delete from public.identity_documents where user_id in ($1, $2)", [USER_A, USER_B]).catch(() => {});
    await client.query("delete from public.license_documents where user_id in ($1, $2)", [USER_A, USER_B]).catch(() => {});
    if (profileBackup) {
      await client.query(
        `update public.profiles
         set full_name = $2,
             phone = $3,
             license_status = $4,
             license_serial = $5,
             license_expires_on = $6,
             emergency_contact_name = $7,
             emergency_contact_phone = $8
         where id = $1`,
        [
          USER_A,
          profileBackup.full_name,
          profileBackup.phone,
          profileBackup.license_status,
          profileBackup.license_serial,
          profileBackup.license_expires_on,
          profileBackup.emergency_contact_name,
          profileBackup.emergency_contact_phone,
        ],
      ).catch(() => {});
    }
    await client.end();
  }
}

verifyDatabase()
  .then(() => {
    console.log("PASS faz 8 profil, rezervasyonlar ve teşhis geçmişi");
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
