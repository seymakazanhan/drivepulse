import fs from "node:fs";
import { register } from "node:module";
import path from "node:path";

import pg from "pg";

register("./ts-resolve-hook.mjs", import.meta.url);

const { RENTAL_CONDITION, buildSpecItems } = await import("../src/features/cars/spec.ts");
const { loginParams, nextTarget, safeNext } = await import("../src/features/auth/redirect.ts");
const { applyOptimistic, mergeFavoriteIds } = await import("../src/features/favorites/logic.ts");
type CarDetail = import("../src/features/cars/types.ts").CarDetail;

const { Client } = pg;

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const CLIO = "10000000-0000-4000-8000-000000000002";
const USER = "20000000-0000-4000-8000-00000000005a";
const OTHER = "20000000-0000-4000-8000-00000000005b";

const clio: CarDetail = {
  id: CLIO,
  brand: "Renault",
  model: "Clio",
  year: 2023,
  category: "economic",
  dailyPrice: 1850,
  fuelType: "gasoline",
  transmission: "manual",
  tirePressurePsi: 32,
  engineType: "1.0 TCe",
  imageUrl: "https://example.com/clio-1.jpg",
  imageUrls: ["https://example.com/clio-1.jpg", "https://example.com/clio-2.jpg"],
  powerHp: 90,
  fuelConsumptionLPer100km: 5.3,
  electricRangeKm: null,
  seats: 5,
  trunkLiters: 391,
};

const modelY: CarDetail = {
  ...clio,
  id: "10000000-0000-4000-8000-000000000007",
  brand: "Tesla",
  model: "Model Y",
  category: "electric",
  fuelType: "electric",
  transmission: "automatic",
  tirePressurePsi: 42,
  powerHp: 384,
  fuelConsumptionLPer100km: null,
  electricRangeKm: 533,
  trunkLiters: 854,
};

const clioSpecs = buildSpecItems(clio);
assert(clioSpecs.map((item) => item.label).join() === "Beygir,Yakıt,Vites,Koltuk,Bagaj,Lastik", "Özellik sırası eksik.");
assert(clioSpecs[0]?.value === "90 bg", "Beygir metni hatalı.");
assert(clioSpecs[1]?.value === "5,3 L/100 km", "Yakıt tüketimi hatalı.");
assert(clioSpecs[2]?.value === "Manuel", "Vites etiketi hatalı.");
assert(clioSpecs[3]?.value === "5 koltuk", "Koltuk metni hatalı.");
assert(clioSpecs[4]?.value === "391 L", "Bagaj metni hatalı.");
assert(clioSpecs[5]?.value === "32 PSI", "Lastik basıncı hatalı.");

const electricSpecs = buildSpecItems(modelY);
assert(electricSpecs[1]?.key === "range", "Elektrikli araçta yakıt kutusu kaldı.");
assert(electricSpecs[1]?.value === "533 km menzil", "Menzil metni hatalı.");
assert(RENTAL_CONDITION.includes("Günlük ücret"), "Kiralama koşulu yazılmadı.");

assert(applyOptimistic(["a"], "b", true).join() === "a,b", "Favori ekleme iyimser listeyi güncellemedi.");
assert(applyOptimistic(["a", "b"], "b", false).join() === "a", "Favori çıkarma iyimser listeyi güncellemedi.");
assert(applyOptimistic(["a"], "a", true).join() === "a", "Aynı favori iki kez eklendi.");
const pending = new Map<string, boolean>([
  ["b", false],
  ["c", true],
]);
assert(mergeFavoriteIds(["a", "b"], pending).join() === "a,c", "Sunucu listesi bekleyen dokunuşu ezdi.");

assert(safeNext("/favorites") === "/favorites", "Favoriler dönüş yolu kapandı.");
assert(safeNext(`/car/${CLIO}`) === `/car/${CLIO}`, "Araç detayı dönüş yolu kapandı.");
assert(safeNext("/booking") === "/booking", "Rezervasyon dönüş yolu kapandı.");
assert(safeNext("https://evil.example/booking") === "/", "Dış adres içeri alındı.");
assert(safeNext("/booking?carId=../admin") === "/", "Sorgu içeren dönüş yolu içeri alındı.");
assert(nextTarget("/booking", CLIO).pathname === "/booking", "Tarih adımı aracı taşımadı.");
assert(loginParams("/booking", CLIO).carId === CLIO, "Giriş, seçilen aracı düşürdü.");
assert(loginParams(`/car/${CLIO}`, undefined).redirect === `/car/${CLIO}`, "Kalp, detay ekranına dönemiyor.");

const root = process.cwd();
function source(relative: string) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

const detail = source("src/features/cars/CarDetailScreen.tsx");
const gallery = source("src/features/cars/CarGallery.tsx");
const specs = source("src/features/cars/SpecGrid.tsx");
const rent = source("src/features/cars/RentBar.tsx");
const favorites = source("src/features/favorites/FavoritesScreen.tsx");
const store = source("src/features/favorites/store.ts");
const api = source("src/features/cars/api.ts");
const account = source("src/features/auth/AccountPanel.tsx");
const home = source("src/features/cars/HomeScreen.tsx");

assert(detail.includes("<CarGallery"), "Detayda galeri yok.");
assert(detail.includes("<SpecGrid"), "Detayda özellik ızgarası yok.");
assert(detail.includes("<RentBar"), "Detayda sabit çubuk yok.");
assert(detail.includes("<FavoriteButton"), "Detayda kalp yok.");
assert(gallery.includes('cachePolicy="memory-disk"'), "Galeri görseli önbelleğe alınmıyor.");
assert(gallery.includes("pagingEnabled"), "Galeri sayfa sayfa kaymıyor.");
assert(gallery.includes("useAnimatedScrollHandler"), "Galeri geçişi animasyonsuz.");
assert(specs.includes("<GlassCard"), "Özellikler cam kartta değil.");
assert(rent.includes("Tarih Seç ve Kirala"), "Kiralama aksiyonu yok.");
assert(rent.includes("formatDailyPrice"), "Günlük ücret çubukta yok.");
assert(favorites.includes("<FlashList"), "Favori listesi FlashList değil.");
assert(!favorites.includes("ScrollView"), "Favori listesi ScrollView kullanıyor.");
const toggle = store.slice(store.indexOf("toggle:"));
assert(toggle.includes("applyOptimistic"), "Favori kalbi sunucu yanıtını bekliyor.");
assert(toggle.indexOf("applyOptimistic") < toggle.indexOf("await addFavorite"), "Arayüz, kayıttan sonra güncelleniyor.");
assert(api.includes('onConflict: "user_id,car_id"'), "Favori kaydı çakışmayı yönetmiyor.");
assert(account.includes("Favori Araçlarım"), "Profilde favori girişi yok.");
assert(home.includes('pathname: "/car/[id]"'), "Ana sayfa karta dokununca detaya gitmiyor.");
assert(!home.includes("ScrollView"), "Ana sayfa listesi ScrollView kullanıyor.");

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

async function asUser(client: pg.Client, userId: string, run: () => Promise<void>) {
  await client.query("begin");
  await client.query("select set_config('request.jwt.claim.sub', $1, true)", [userId]);
  await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
  await client.query("set local role authenticated");
  try {
    await run();
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

async function verifyPersistence() {
  const env = readEnvFile(path.join(root, ".env"));
  assert(env.EXPO_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1:54321"), "Doğrulama yalnızca yerel API adresine bakar.");
  const runtime = JSON.parse(fs.readFileSync(path.join(root, ".local", "runtime.json"), "utf8")) as { db: pg.ClientConfig };
  const client = new Client(runtime.db);
  await client.connect();
  try {
    await client.query("delete from auth.users where id = any($1::uuid[])", [[USER, OTHER]]);
    await client.query("insert into auth.users (id, email) values ($1, $2), ($3, $4)", [
      USER,
      "faz5-a@drivepulse.test",
      OTHER,
      "faz5-b@drivepulse.test",
    ]);

    await asUser(client, USER, async () => {
      await client.query("insert into public.favorites (user_id, car_id) values ($1, $2)", [USER, CLIO]);
      const own = await client.query("select car_id from public.favorites where car_id = $1", [CLIO]);
      assert(own.rows.length === 1, "Favori kaydı kendi sahibine görünmedi.");
    });

    const persisted = await client.query(
      `select c.brand, c.model
       from public.favorites f
       join public.cars c on c.id = f.car_id
       where f.user_id = $1 and f.car_id = $2`,
      [USER, CLIO],
    );
    assert(persisted.rows.length === 1, "Favori uygulama kapanınca kaybolacak şekilde yazılmadı.");
    assert(persisted.rows[0].brand === "Renault" && persisted.rows[0].model === "Clio", "Favori yanlış araca bağlandı.");

    await asUser(client, OTHER, async () => {
      const other = await client.query("select car_id from public.favorites");
      assert(other.rows.length === 0, "Favori başka kullanıcıya göründü.");
    });

    await asUser(client, USER, async () => {
      await client.query("delete from public.favorites where user_id = $1 and car_id = $2", [USER, CLIO]);
      const gone = await client.query("select car_id from public.favorites where car_id = $1", [CLIO]);
      assert(gone.rows.length === 0, "Favoriden çıkarma kalıcı olmadı.");
    });
  } finally {
    await client.query("delete from auth.users where id = any($1::uuid[])", [[USER, OTHER]]);
    await client.end();
  }
}

verifyPersistence()
  .then(() => {
    console.log("PASS faz 5 detay, özellikler, iyimser favori ve kalıcı kayıt");
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
