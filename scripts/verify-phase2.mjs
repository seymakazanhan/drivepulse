import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import pg from "pg";

const { Client } = pg;

const root = process.cwd();
const CLIO_ID = "10000000-0000-4000-8000-000000000002";
const USER_A = "20000000-0000-4000-8000-00000000000a";
const USER_B = "20000000-0000-4000-8000-00000000000b";
const EXPECTED = [
  ["Fiat", "Egea"],
  ["Renault", "Clio"],
  ["Toyota", "Corolla"],
  ["Dacia", "Duster"],
  ["Volkswagen", "Tiguan"],
  ["Hyundai", "Ioniq 5"],
  ["Tesla", "Model Y"],
  ["BMW", "520i"],
  ["Audi", "A6"],
  ["Mercedes-Benz", "E 200"],
];

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return {};
  }
  const values = {};
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match) {
      values[match[1].trim()] = match[2].trim();
    }
  }
  return values;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function rest(url, anonKey, token, resource, options = {}) {
  const response = await fetch(`${url}/rest/v1/${resource}`, {
    method: options.method ?? "GET",
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body };
}

export async function verifyPhase2() {
  const env = readEnvFile(path.join(root, ".env"));
  const runtime = JSON.parse(fs.readFileSync(path.join(root, ".local", "runtime.json"), "utf8"));
  const url = env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  assert(url?.startsWith("http://127.0.0.1:54321"), "Doğrulama yalnızca yerel API adresine bakar.");
  assert(anonKey, "Anon anahtarı .env içinde yok.");

  const results = [];
  const pass = (name) => {
    results.push(name);
    console.log(`PASS ${name}`);
  };

  const catalog = await rest(
    url,
    anonKey,
    anonKey,
    "cars?select=brand,model,category,recommended_tire_pressure_psi&order=daily_price.asc",
  );
  assert(catalog.status === 200 && Array.isArray(catalog.body), "Araç listesi alınamadı.");
  assert(catalog.body.length >= 8, `En az 8 araç bekleniyordu, gelen: ${catalog.body.length}`);
  const pairs = catalog.body.map((car) => `${car.brand} ${car.model}`);
  for (const [brand, model] of EXPECTED) {
    assert(pairs.includes(`${brand} ${model}`), `${brand} ${model} listede yok.`);
  }
  const categories = new Set(catalog.body.map((car) => car.category));
  for (const category of ["economic", "suv", "luxury", "electric"]) {
    assert(categories.has(category), `${category} kategorisi yok.`);
  }
  const tesla = catalog.body.find((car) => car.brand === "Tesla" && car.model === "Model Y");
  assert(Number(tesla?.recommended_tire_pressure_psi) === 42, "Tesla Model Y lastik basıncı 42 PSI olmalı.");
  pass("anon araç kataloğunu okudu");

  const anonInsert = await rest(url, anonKey, anonKey, "cars", {
    method: "POST",
    body: { brand: "Gizli", model: "Kayit", year: 2024, category: "economic" },
  });
  assert(anonInsert.status === 401 || anonInsert.status === 403, "Anonim kullanıcı araç ekleyebildi.");
  pass("anon araç ekleyemedi");

  const client = new Client(runtime.db);
  await client.connect();
  try {
    await client.query("delete from auth.users where id = any($1::uuid[])", [[USER_A, USER_B]]);
    await client.query("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [
      USER_A,
      "faz2-a@drivepulse.test",
      USER_B,
      "faz2-b@drivepulse.test",
    ]);
    await client.query("delete from public.profiles where id = any($1::uuid[])", [[USER_A, USER_B]]);
    await client.query(
      `insert into public.profiles (id, license_status, license_serial, license_expires_on)
       values ($1, 'valid', 'AA123456', '2030-08-15')`,
      [USER_A],
    );

    await client.query("begin");
    await client.query(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status)
       values ($1, $2, '2028-04-04T07:00:00Z', '2028-04-06T07:00:00Z', 3700, 'active')`,
      [USER_A, CLIO_ID],
    );
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [USER_A]);
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: USER_A })]);
    await client.query("set local role authenticated");
    const ownSql = await client.query("select count(*)::int as total from public.bookings");
    assert(ownSql.rows[0].total === 1, "Sahip kendi rezervasyonunu SQL üzerinden göremedi.");
    await client.query("reset role");
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [USER_B]);
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: USER_B })]);
    await client.query("set local role authenticated");
    const otherSql = await client.query("select count(*)::int as total from public.bookings");
    assert(otherSql.rows[0].total === 0, "Başka kullanıcı rezervasyonu SQL üzerinden gördü.");
    await client.query("rollback");
    pass("SQL RLS rezervasyonu yalnız sahibine gösterdi");

    const userToken = runtime.tokens.userA;
    const userBToken = runtime.tokens.userB;

    const profile = await rest(url, anonKey, userToken, "profiles", {
      method: "POST",
      body: {
        id: USER_A,
        full_name: "Aylin Kaya",
        phone: "5551112233",
        license_status: "pending",
        license_serial: "AA123456",
        license_expires_on: "2030-08-15",
        emergency_contact_name: "Kerem Kaya",
        emergency_contact_phone: "5559998877",
      },
    });
    assert(profile.status === 201 || profile.status === 200 || profile.status === 409, `Profil eklenemedi: ${profile.status} ${JSON.stringify(profile.body)}`);
    await client.query(
      `update public.profiles
       set license_status = 'valid', license_serial = 'AA123456', license_expires_on = '2030-08-15'
       where id = $1`,
      [USER_A],
    );

    const booking = await rest(url, anonKey, userToken, "bookings", {
      method: "POST",
      body: {
        user_id: USER_A,
        car_id: CLIO_ID,
        starts_at: "2028-04-04T07:00:00Z",
        ends_at: "2028-04-06T07:00:00Z",
        total_amount: 3700,
        status: "active",
      },
    });
    assert(booking.status === 401 || booking.status === 403, `Doğrudan rezervasyon yazması açık kaldı: ${booking.status}`);
    await client.query(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status)
       values ($1, $2, '2028-04-04T07:00:00Z', '2028-04-06T07:00:00Z', 3700, 'active')`,
      [USER_A, CLIO_ID],
    );

    const favorite = await rest(url, anonKey, userToken, "favorites", {
      method: "POST",
      body: { user_id: USER_A, car_id: CLIO_ID },
    });
    assert(favorite.status === 201, `Favori eklenemedi: ${favorite.status} ${JSON.stringify(favorite.body)}`);

    const directDiagnostic = await rest(url, anonKey, userToken, "ai_diagnostics", {
      method: "POST",
      body: {
        user_id: USER_A,
        car_id: CLIO_ID,
        media_kind: "image",
        media_url: "https://example.com/ikaz.jpg",
        urgency: "critical",
        explanation: "Motor arıza lambası yanıyor.",
        immediate_action: "Aracı güvenli bir yere çek.",
      },
    });
    assert(directDiagnostic.status === 401 || directDiagnostic.status === 403, `Teşhis REST yazması açık kaldı: ${directDiagnostic.status}`);
    const liveBooking = await client.query(
      `insert into public.bookings (user_id, car_id, starts_at, ends_at, total_amount, status, payment_status)
       values ($1, $2, now() - interval '1 hour', now() + interval '1 day', 2200, 'active', 'paid')
       returning id`,
      [USER_A, CLIO_ID],
    );
    const diagnostic = await rest(url, anonKey, userToken, "rpc/save_own_diagnostic", {
      method: "POST",
      body: {
        p_car_id: CLIO_ID,
        p_booking_id: liveBooking.rows[0].id,
        p_media_kind: "image",
        p_media_url: "vision://jpeg/abcd1234/1200",
        p_light_name: "Motor arızası",
        p_urgency: "critical",
        p_explanation: "Motor arıza lambası yanıyor.",
        p_immediate_action: "Aracı güvenli bir yere çek.",
        p_needed_service_type: "mechanic",
      },
    });
    assert(diagnostic.status === 200 && typeof diagnostic.body === "string", `Teşhis eklenemedi: ${diagnostic.status} ${JSON.stringify(diagnostic.body)}`);
    await client.query("delete from public.bookings where id = $1", [liveBooking.rows[0].id]);
    pass("kullanıcı kendi profil, favori ve teşhis kaydını yazdı; rezervasyon doğrudan yazılamadı");

    for (const table of ["profiles", "bookings", "favorites", "ai_diagnostics"]) {
      const own = await rest(url, anonKey, userToken, `${table}?select=*`);
      const other = await rest(url, anonKey, userBToken, `${table}?select=*`);
      const anon = await rest(url, anonKey, anonKey, `${table}?select=*`);
      assert(own.status === 200 && Array.isArray(own.body) && own.body.length === 1, `${table} kendi kaydını göstermedi.`);
      assert(other.status === 200 && Array.isArray(other.body) && other.body.length === 0, `${table} başka kullanıcıya göründü.`);
      assert(
        (anon.status === 200 && Array.isArray(anon.body) && anon.body.length === 0) || anon.status === 401 || anon.status === 403,
        `${table} anonime açıldı.`,
      );
    }
    pass("RLS kayıtları yalnız sahibine gösterdi");

    const stolen = await rest(url, anonKey, userToken, "bookings", {
      method: "POST",
      body: {
        user_id: USER_B,
        car_id: CLIO_ID,
        starts_at: "2026-12-24T10:00:00Z",
        ends_at: "2026-12-25T10:00:00Z",
        total_amount: 1850,
        status: "active",
      },
    });
    assert(stolen.status === 401 || stolen.status === 403, "Kullanıcı başkasının adına rezervasyon yazabildi.");
    pass("başka kullanıcı adına rezervasyon yazılamadı");
  } finally {
    await client.query("delete from auth.users where id = any($1::uuid[])", [[USER_A, USER_B]]);
    await client.end();
  }

  console.log(`OK ${results.length} kontrol geçti.`);
  return results;
}

const invokedPath = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : "";
if (import.meta.url === invokedPath) {
  verifyPhase2().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
