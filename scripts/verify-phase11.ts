import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { register } from "node:module";

register("./ts-resolve-hook.mjs", import.meta.url);

const { jwtSecret } = await import("./jwt-secret.mjs");
process.env.JWT_SECRET = jwtSecret;

const { safeNext } = await import("../src/features/auth/redirect.ts");
const { FIND_NEARBY_LABEL, START_ROUTE_LABEL, guidanceCopy } = await import("../src/features/places/copy.ts");
const { DARK_MAP_STYLE } = await import("../src/features/places/darkMap.ts");
const { PLACES_AUTH, PLACES_FAILED, PLACES_NOT_READY, PLACES_QUERY } = await import("../src/features/places/errors.ts");
const { handleNearbyHttp } = await import("../src/features/places/engine.ts");
const { MAX_ACCURACY_METERS, acceptFix } = await import("../src/features/places/fix.ts");
const {
  SEARCH_RADIUS_METERS,
  cleanBrand,
  driveSeconds,
  formatDistance,
  formatDuration,
  haversineMeters,
  parseNearbyResponse,
  placeQuery,
  rankPlaces,
  readPlaces,
} = await import("../src/features/places/match.ts");
const { directionLinks, directionTarget } = await import("../src/features/places/navigate.ts");
const { guideParams, parseGuideRequest } = await import("../src/features/places/params.ts");
const { frameFor, project, regionFor } = await import("../src/features/places/projection.ts");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function bearer(role) {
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

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const origin = { latitude: 41.0369, longitude: 28.985 };
const shell = {
  id: "shell",
  displayName: { text: "Shell" },
  location: { latitude: 41.0558, longitude: 28.985 },
  businessStatus: "OPERATIONAL",
  currentOpeningHours: { openNow: true },
  formattedAddress: "İstiklal Caddesi",
};
const closedForever = {
  id: "old",
  displayName: { text: "Eski Pompa" },
  location: { latitude: 41.04, longitude: 28.99 },
  businessStatus: "CLOSED_PERMANENTLY",
  currentOpeningHours: { openNow: false },
};

assert(MAX_ACCURACY_METERS === 150, "Hassas konum eşiği 150 metreyi aştı.");
assert(acceptFix({ latitude: 41, longitude: 29, accuracy: 20 })?.accuracy === 20, "Net konum reddedildi.");
assert(acceptFix({ latitude: 41, longitude: 29, accuracy: null }) != null, "Doğruluğu bilinmeyen konum reddedildi.");
assert(acceptFix({ latitude: 41, longitude: 29, accuracy: 151 }) == null, "Kaba konum hassas kabul edildi.");
assert(acceptFix({ latitude: 91, longitude: 29, accuracy: 10 }) == null, "Geçersiz enlem kabul edildi.");

assert(haversineMeters(origin, origin) === 0, "Aynı noktanın mesafesi sıfır değil.");
const degree = haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 });
assert(degree > 110_000 && degree < 112_500, "Mesafe hesabı kaydı.");
assert(formatDistance(2100) === "2.1 km" && formatDistance(400) === "400 m", "Mesafe metni 2.1 km biçiminde değil.");
assert(formatDuration(240) === "4 dk" && formatDuration(5400) === "1 sa 30 dk", "Varış süresi metni kaydı.");
assert(driveSeconds(0) >= 60, "Süre sıfıra düştü.");

assert(placeQuery("gas_station", null).includedType === "gas_station" && placeQuery("gas_station", null).textQuery.includes("akaryakıt"), "Akaryakıt araması kurulmadı.");
assert(placeQuery("tire_shop", null).textQuery === "lastikçi" && placeQuery("tire_shop", null).includedType === "car_repair", "Lastikçi araması kurulmadı.");
assert(placeQuery("mechanic", "BMW").textQuery === "BMW yetkili oto servis", "Yetkili servis araması markayı taşımıyor.");
assert(placeQuery("tow_truck", null).textQuery.includes("çekici") && placeQuery("tow_truck", null).includedType == null, "Çekici araması kurulmadı.");
assert(cleanBrand("BMW<script>") === "BMWscript" && !cleanBrand("BMW<script>")?.includes("<"), "Marka sorgusu temizlenmedi.");
assert(SEARCH_RADIUS_METERS === 12_000, "Arama yarıçapı kaydı.");

const kept = readPlaces({ places: [shell, closedForever, shell] }, true);
assert(kept.length === 1 && kept[0]?.name === "Shell" && kept[0].openNow, "Kalıcı kapalı yer veya tekrar elenmedi.");
assert(readPlaces({ places: [] }, true).length === 0, "Boş mekan listesi doldu.");

const ranked = rankPlaces([
  { id: "closed", name: "Kapalı", latitude: 1, longitude: 1, distanceMeters: 100, durationSeconds: 60, openNow: false, address: null },
  { id: "open", name: "Açık", latitude: 1, longitude: 1, distanceMeters: 800, durationSeconds: 300, openNow: true, address: null },
]);
assert(ranked[0]?.id === "open", "Kapalı yer açık yerin önüne geçti.");
assert(parseNearbyResponse({ places: ranked })?.length === 2, "Mekan yanıtı okunmadı.");
assert(parseNearbyResponse({ places: [{ id: "x" }] }) == null, "Eksik mekan yanıtı kabul edildi.");

const sentence = guidanceCopy({
  serviceType: "gas_station",
  placeName: "Shell",
  distanceMeters: 2100,
  psi: 34,
  brand: null,
  model: null,
});
assert(sentence === "2.1 km ilerideki Shell istasyonuna gidip ön lastiklere 34 PSI hava basmalısınız.", "Yönlendirme cümlesi örnekle uyuşmuyor.");
assert(guidanceCopy({ serviceType: "mechanic", placeName: "Bosch", distanceMeters: 2100, psi: null, brand: "BMW", model: "320" }).includes("BMW 320"), "Servis cümlesi aracı taşımıyor.");
assert(guidanceCopy({ serviceType: "tow_truck", placeName: "Yol Yardım", distanceMeters: 2100, psi: null, brand: null, model: null }).includes("yerinden oynatma"), "Çekici uyarısı eksik.");
assert(FIND_NEARBY_LABEL === "En Yakın Çözüm Noktasını Bul" && START_ROUTE_LABEL === "Yol Tarifi Başlat", "Ekran komutları değişti.");

const request = {
  serviceType: "gas_station",
  psi: 34,
  brand: "BMW",
  model: "320",
  action: "Lastik basıncını kontrol et.",
  title: "Lastik basıncı",
};
const parsed = parseGuideRequest(guideParams(request));
assert(parsed?.psi === 34 && parsed.brand === "BMW" && parsed.title === "Lastik basıncı", "Yönlendirme parametresi gidip gelmedi.");
assert(parseGuideRequest({ service: "dealership" }) == null, "Bilinmeyen servis türü kabul edildi.");
assert(parseGuideRequest({ service: "gas_station", psi: "10" }) == null, "Geçersiz lastik basıncı kabul edildi.");
assert(parseGuideRequest({ service: "mechanic" })?.psi == null, "Basınçsız servis araması kapandı.");
assert(safeNext("/guide") === "/guide", "Harita dönüş yolu kapandı.");

const links = directionLinks(41.0082, 28.9784);
assert(links != null && links.google.includes("41.008200,28.978400") && links.google.includes("travelmode=driving"), "Google rota adresi eksik.");
assert(directionTarget("ios", links, false) === links.apple, "iOS Apple Haritalar rotasına düşmedi.");
assert(directionTarget("ios", links, true) === links.googleApp, "iOS Google Haritalar uygulaması seçilmedi.");
assert(directionTarget("android", links, false) === links.google && directionTarget("web", links, false) === links.google, "Android ve web Google rotasına çıkmadı.");
assert(directionLinks(120, 10) == null, "Geçersiz rota koordinatı üretildi.");

const frame = frameFor(origin, { latitude: 41.0558, longitude: 28.985 }, 360, 240);
const from = project(origin.latitude, origin.longitude, frame.zoom);
const to = project(41.0558, 28.985, frame.zoom);
assert(Math.abs(from.x - to.x) <= 360 * 0.7 && Math.abs(from.y - to.y) <= 240 * 0.7, "Harita iki noktayı kadraja alamadı.");
const region = regionFor(origin, { latitude: 41.0558, longitude: 28.985 });
assert(region.latitudeDelta > Math.abs(41.0558 - origin.latitude), "Harita bölgesi noktayı dışarıda bırakıyor.");
assert(DARK_MAP_STYLE.some((rule) => rule.elementType === "geometry" && rule.stylers.some((item) => item.color === "#0B1528")), "Harita zemini eksik.");
assert(DARK_MAP_STYLE.some((rule) => rule.featureType === "road" && rule.stylers.some((item) => item.color === "#14223D")), "Harita yolu eksik.");

const apiKey = "test-maps-key-value";
const calls = [];
const fetchImpl = async (url, init) => {
  calls.push({ url: String(url), init });
  if (String(url).includes("places:searchText")) {
    const body = JSON.parse(String(init?.body));
    if (body.openNow) {
      return jsonResponse({ places: [shell, closedForever] });
    }
    return jsonResponse({ places: [] });
  }
  if (String(url).includes("distancematrix")) {
    return jsonResponse({
      status: "OK",
      rows: [{ elements: [{ status: "OK", distance: { value: 2100 }, duration: { value: 240 } }] }],
    });
  }
  throw new Error(`beklenmeyen adres ${url}`);
};

const found = await handleNearbyHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: { latitude: origin.latitude, longitude: origin.longitude, serviceType: "gas_station" },
  apiKey,
  fetchImpl,
});
assert(found.status === 200 && "places" in found.body && found.places == null, "Başarılı yanıt hata gibi duruyor.");
const places = "places" in found.body ? found.body.places : [];
assert(places.length === 1 && places[0]?.name === "Shell", "Açık istasyon dönmedi.");
assert(places[0]?.distanceMeters === 2100 && places[0].durationSeconds === 240 && places[0].openNow, "Mesafe veya süre bağlanmadı.");
assert(
  guidanceCopy({ serviceType: "gas_station", placeName: places[0].name, distanceMeters: places[0].distanceMeters, psi: 34, brand: null, model: null }) === sentence,
  "Dönen istasyon yönlendirme cümlesine oturmadı.",
);
assert(!JSON.stringify(found.body).includes(apiKey), "Harita anahtarı yanıtta göründü.");
const search = calls.find((call) => call.url.includes("places:searchText"));
const searchBody = JSON.parse(String(search?.init?.body));
assert(searchBody.textQuery.includes("akaryakıt") && searchBody.includedType === "gas_station" && searchBody.openNow === true, "Açık akaryakıt araması gitmedi.");
assert(searchBody.locationBias.circle.radius === SEARCH_RADIUS_METERS, "Arama çemberi kaydı.");
assert(searchBody.locationBias.circle.center.latitude === origin.latitude, "Arama merkezi kaydı.");
assert(search?.init?.headers?.["X-Goog-Api-Key"] === apiKey, "Places anahtarı başlıkta değil.");
assert(!String(search?.init?.body).includes(apiKey), "Places anahtarı gövdeye yazıldı.");
assert(calls.some((call) => call.url.includes("distancematrix") && call.url.includes(encodeURIComponent(apiKey))), "Süre hesabı anahtarı sunucuda kullanmadı.");
assert(calls.filter((call) => call.url.includes("places:searchText")).length === 1, "Açık sonuç varken ikinci arama yapıldı.");

const anon = await handleNearbyHttp({
  method: "POST",
  authorization: bearer("anon"),
  body: { latitude: origin.latitude, longitude: origin.longitude, serviceType: "gas_station" },
  apiKey,
  fetchImpl,
});
assert(anon.status === 401 && "error" in anon.body && anon.body.error === PLACES_AUTH, "Anonim harita araması açıldı.");
const bad = await handleNearbyHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: { latitude: 99, longitude: 29, serviceType: "gas_station" },
  apiKey,
  fetchImpl,
});
assert(bad.status === 400 && "error" in bad.body && bad.body.error === PLACES_QUERY, "Bozuk koordinat reddedilmedi.");
const missingKey = await handleNearbyHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: { latitude: origin.latitude, longitude: origin.longitude, serviceType: "gas_station" },
  apiKey: "",
  fetchImpl: async () => {
    throw new Error("anahtarsız arama ağa çıktı");
  },
});
assert(missingKey.status === 503 && "error" in missingKey.body && missingKey.body.error === PLACES_NOT_READY, "Anahtarsız servis hazır göründü.");
const wrongMethod = await handleNearbyHttp({
  method: "GET",
  authorization: bearer("authenticated"),
  body: null,
  apiKey,
  fetchImpl,
});
assert(wrongMethod.status === 405 && "error" in wrongMethod.body && wrongMethod.body.error === PLACES_FAILED, "GET araması kabul edildi.");

let relaxedCalls = 0;
const relaxed = await handleNearbyHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: { latitude: origin.latitude, longitude: origin.longitude, serviceType: "tire_shop" },
  apiKey,
  fetchImpl: async (url, init) => {
    if (!String(url).includes("places:searchText")) {
      return jsonResponse({ status: "REQUEST_DENIED" }, 403);
    }
    relaxedCalls += 1;
    const body = JSON.parse(String(init?.body));
    if (relaxedCalls < 3) {
      return jsonResponse({ places: [] });
    }
    assert(body.includedType == null && body.textQuery === "lastikçi", "Tür filtresi kalkmadan üçüncü arama yapıldı.");
    return jsonResponse({
      places: [
        {
          id: "tire",
          displayName: { text: "Lastik Dünyası" },
          location: { latitude: 41.04, longitude: 28.99 },
          businessStatus: "OPERATIONAL",
          currentOpeningHours: { openNow: false },
        },
      ],
    });
  },
});
assert(relaxed.status === 200 && "places" in relaxed.body && relaxed.body.places[0]?.name === "Lastik Dünyası" && relaxed.body.places[0].openNow === false, "Kapalı lastikçi yedeği dönmedi.");
assert(relaxedCalls === 3, "Boş sonuçta arama gevşetilmedi.");

const mechanicCalls = [];
await handleNearbyHttp({
  method: "POST",
  authorization: bearer("authenticated"),
  body: { latitude: origin.latitude, longitude: origin.longitude, serviceType: "mechanic", brand: "BMW" },
  apiKey,
  fetchImpl: async (url, init) => {
    if (String(url).includes("places:searchText")) {
      mechanicCalls.push(JSON.parse(String(init?.body)));
      return jsonResponse({ places: [] });
    }
    return jsonResponse({ status: "ZERO_RESULTS", rows: [] });
  },
});
assert(mechanicCalls[0]?.textQuery === "BMW yetkili oto servis" && mechanicCalls[0].includedType === "car_repair", "Motor arızası yetkili servise gitmedi.");

let abortedOk = false;
let abortedCalls = 0;
try {
  await handleNearbyHttp({
    method: "POST",
    authorization: bearer("authenticated"),
    body: { latitude: origin.latitude, longitude: origin.longitude, serviceType: "gas_station" },
    apiKey,
    signal: AbortSignal.abort(),
    fetchImpl: async () => {
      abortedCalls += 1;
      return jsonResponse({ places: [] });
    },
  });
} catch (error) {
  abortedOk = error instanceof Error && error.name === "AbortError";
}
assert(abortedOk && abortedCalls === 0, "İptal edilen arama ağa çıktı.");

const root = process.cwd();
function source(relative) {
  return fs.readFileSync(path.join(root, relative), "utf8");
}

const uiFiles = [
  "src/features/places/GuideScreen.tsx",
  "src/features/places/PlaceList.tsx",
  "src/features/places/MapCanvas.tsx",
  "src/features/places/MapCanvas.web.tsx",
  "src/features/vision/MechanicScreen.tsx",
  "src/features/diagnostics/HistoryScreen.tsx",
];
for (const file of uiFiles) {
  assert(!/#[0-9A-Fa-f]{3,8}/.test(source(file)), `${file} içine sabit renk yazıldı.`);
}
const clientFiles = [
  ...uiFiles,
  "src/features/places/api.ts",
  "src/features/places/locate.ts",
  "src/features/places/openMap.ts",
  "src/features/places/navigate.ts",
];
for (const file of clientFiles) {
  const text = source(file);
  assert(!text.includes("GOOGLE_MAPS_API_KEY") && !text.includes("AIza") && !text.includes("maps.googleapis") && !text.includes("places.googleapis"), `${file} harita anahtarını istemciye aldı.`);
}
assert(source("src/features/places/MapCanvas.tsx").includes("react-native-maps") && source("src/features/places/MapCanvas.tsx").includes("customMapStyle") && source("src/features/places/MapCanvas.tsx").includes("DARK_MAP_STYLE"), "Koyu harita stili uygulanmadı.");
assert(
  source("src/features/places/MapCanvas.web.tsx").includes("World_Dark_Gray_Base") &&
    source("src/features/places/MapCanvas.web.tsx").includes('cachePolicy="memory-disk"'),
  "Web haritası koyu karo kullanmıyor.",
);
assert(
  source("src/features/places/locate.ts").includes("expo-location") &&
    source("src/features/places/locate.ts").includes("Accuracy.High") &&
    source("src/features/places/locate.ts").includes("maximumAge: 0"),
  "Hassas konum istenmiyor.",
);
assert(source("src/features/places/openMap.ts").includes("Linking.openURL") && source("src/features/places/openMap.ts").includes("directionTarget"), "Yol tarifi cihaz haritasına çıkmıyor.");
assert(source("src/features/places/PlaceList.tsx").includes("FlashList") && !source("src/features/places/PlaceList.tsx").includes("ScrollView"), "Mekan listesi sanallaştırılmadı.");
assert(!source("src/features/places/GuideScreen.tsx").includes("ScrollView") && source("src/features/places/GuideScreen.tsx").includes("İsteği iptal et"), "Harita ekranı iptal edilemiyor.");
assert(source("src/features/places/api.ts").includes('invoke("nearby-places"'), "Arama Edge Function dışına çıktı.");
const mechanic = source("src/features/vision/MechanicScreen.tsx");
const history = source("src/features/diagnostics/HistoryScreen.tsx");
assert(mechanic.includes("FIND_NEARBY_LABEL") && mechanic.split("FIND_NEARBY_LABEL").length >= 3, "Teşhis sonucundan haritaya çıkış eksik.");
assert(history.includes("FIND_NEARBY_LABEL") && history.includes("FlashList") && !history.includes("ScrollView"), "Geçmişten haritaya çıkış listeyi bozdu.");
const edge = source("supabase/functions/nearby-places/index.ts");
assert(edge.includes('Deno.env.get("GOOGLE_MAPS_API_KEY")') && edge.includes("handleNearbyHttp") && !edge.includes("AIza"), "Harita fonksiyonu anahtarı ortamdan okumuyor.");
assert(source("scripts/gateway.mjs").includes("/functions/v1/nearby-places") && source("scripts/gateway.mjs").includes("GOOGLE_MAPS_API_KEY"), "Yerel kapı harita aramasını iletmiyor.");
assert(source("app.json").includes("expo-location") && source("app.json").includes("En yakın çözüm noktasını bulmak için konumuna ihtiyaç var."), "Konum izni tanımsız.");
assert(source("app.json").includes("comgooglemaps"), "iOS harita uygulaması sorgusu eksik.");
assert(source("package.json").includes("expo-location") && source("package.json").includes("react-native-maps"), "Konum veya harita paketi eksik.");
const config = source("app.config.js");
assert(config.includes("process.env.GOOGLE_MAPS_API_KEY") && config.includes("googleMaps") && !config.includes("AIza"), "Harita anahtarı yapılandırma dosyasına yazıldı.");

function readEnvFile(filePath) {
  const values = {};
  if (!fs.existsSync(filePath)) {
    return values;
  }
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([^#=]+)=(.*)$/);
    if (match?.[1]) {
      values[match[1].trim()] = match[2]?.trim() ?? "";
    }
  }
  return values;
}

async function verifyGateway() {
  const env = readEnvFile(path.join(root, ".env"));
  const runtimePath = path.join(root, ".local", "runtime.json");
  assert(fs.existsSync(runtimePath), "Yerel oturum dosyası yok.");
  assert(env.EXPO_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1:54321"), "Doğrulama yalnızca yerel API adresine bakar.");
  const runtime = JSON.parse(fs.readFileSync(runtimePath, "utf8"));
  const url = env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  assert(anonKey, "Anon anahtarı .env içinde yok.");
  const anonCall = await fetch(`${url}/functions/v1/nearby-places`, {
    method: "POST",
    headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ latitude: origin.latitude, longitude: origin.longitude, serviceType: "gas_station" }),
  });
  const anonBody = await anonCall.json();
  assert(anonCall.status === 401 && anonBody.error === PLACES_AUTH, `Anonim kapı haritayı açtı: ${anonCall.status}`);
  const badCall = await fetch(`${url}/functions/v1/nearby-places`, {
    method: "POST",
    headers: { apikey: anonKey, Authorization: `Bearer ${runtime.tokens.userA}`, "Content-Type": "application/json" },
    body: JSON.stringify({ latitude: 99, longitude: 29, serviceType: "gas_station" }),
  });
  const badBody = await badCall.json();
  assert(badCall.status === 400 && badBody.error === PLACES_QUERY, `Yerel kapı bozuk konumu reddetmedi: ${badCall.status} ${badBody.error ?? ""}`);
  const mapsKey = env.GOOGLE_MAPS_API_KEY?.trim() ?? "";
  if (mapsKey.length < 10) {
    const notReady = await fetch(`${url}/functions/v1/nearby-places`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${runtime.tokens.userA}`, "Content-Type": "application/json" },
      body: JSON.stringify({ latitude: origin.latitude, longitude: origin.longitude, serviceType: "gas_station" }),
    });
    const notReadyBody = await notReady.json();
    assert(notReady.status === 503 && notReadyBody.error === PLACES_NOT_READY, `Anahtarsız kapı hazır göründü: ${notReady.status}`);
  }
}

verifyGateway()
  .then(() => {
    console.log("PASS faz 11 konum ve harita");
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
