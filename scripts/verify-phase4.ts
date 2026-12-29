import fs from "node:fs";
import path from "node:path";

import {
  PRICE_CEILING,
  PRICE_FLOOR,
  SEARCH_DEBOUNCE_MS,
  filterCars,
  foldSearch,
  hasDetailFilters,
} from "../src/features/cars/filter.ts";
import { greetingForHour, greetingLine } from "../src/features/cars/greeting.ts";
import type { CarSummary } from "../src/features/cars/types.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const cars: CarSummary[] = [
  {
    id: "clio",
    brand: "Renault",
    model: "Clio",
    year: 2023,
    category: "economic",
    dailyPrice: 1850,
    fuelType: "gasoline",
    transmission: "manual",
    tirePressurePsi: 32,
    engineType: "1.0 TCe",
    imageUrl: "https://example.com/clio.jpg",
  },
  {
    id: "duster",
    brand: "Dacia",
    model: "Duster",
    year: 2024,
    category: "suv",
    dailyPrice: 2950,
    fuelType: "gasoline",
    transmission: "manual",
    tirePressurePsi: 33,
    engineType: "1.3 TCe",
    imageUrl: null,
  },
  {
    id: "tiguan",
    brand: "Volkswagen",
    model: "Tiguan",
    year: 2023,
    category: "suv",
    dailyPrice: 4500,
    fuelType: "diesel",
    transmission: "automatic",
    tirePressurePsi: 35,
    engineType: "2.0 TDI",
    imageUrl: "https://example.com/tiguan.jpg",
  },
  {
    id: "ioniq",
    brand: "Hyundai",
    model: "Ioniq 5",
    year: 2024,
    category: "electric",
    dailyPrice: 6100,
    fuelType: "electric",
    transmission: "automatic",
    tirePressurePsi: 36,
    engineType: "77.4 kWh",
    imageUrl: "https://example.com/ioniq.jpg",
  },
  {
    id: "bmw",
    brand: "BMW",
    model: "520i",
    year: 2024,
    category: "luxury",
    dailyPrice: 7800,
    fuelType: "gasoline",
    transmission: "automatic",
    tirePressurePsi: 33,
    engineType: "2.0 TwinPower",
    imageUrl: "https://example.com/bmw.jpg",
  },
];

const open = {
  category: "all" as const,
  query: "",
  minPrice: PRICE_FLOOR,
  maxPrice: PRICE_CEILING,
  transmission: "all" as const,
  fuel: "all" as const,
};

const ids = (rows: CarSummary[]) => rows.map((car) => car.id);

assert(ids(filterCars(cars, open)).join() === "clio,duster,tiguan,ioniq,bmw", "Açık filtre filo sırasını bozdu.");
assert(ids(filterCars(cars, { ...open, category: "suv" })).join() === "duster,tiguan", "SUV filtresi hatalı.");
assert(ids(filterCars(cars, { ...open, category: "luxury" })).join() === "bmw", "Lüks filtresi hatalı.");
assert(ids(filterCars(cars, { ...open, category: "electric" })).join() === "ioniq", "Elektrikli filtresi hatalı.");
assert(ids(filterCars(cars, { ...open, query: "  clio " })).join() === "clio", "Model araması boşlukları ayıklamadı.");
assert(ids(filterCars(cars, { ...open, query: "bmw" })).join() === "bmw", "Marka araması küçük harfi kaçırdı.");
assert(ids(filterCars(cars, { ...open, query: "ioniq" })).join() === "ioniq", "Ioniq araması Türkçe harfte koptu.");
assert(foldSearch("Ioniq").includes(foldSearch("ioniq")), "Arama katlaması I harfini eşitlemedi.");
assert(ids(filterCars(cars, { ...open, query: "TDI" })).length === 0, "Arama motor tipine baktı; yalnız marka ve model olmalı.");
assert(ids(filterCars(cars, { ...open, minPrice: 4000, maxPrice: 6200 })).join() === "tiguan,ioniq", "Fiyat aralığı hatalı.");
assert(ids(filterCars(cars, { ...open, minPrice: 1850, maxPrice: 1850 })).join() === "clio", "Fiyat sınırları dahil değil.");
assert(ids(filterCars(cars, { ...open, transmission: "manual" })).join() === "clio,duster", "Vites filtresi hatalı.");
assert(ids(filterCars(cars, { ...open, fuel: "diesel" })).join() === "tiguan", "Yakıt filtresi hatalı.");
assert(
  ids(filterCars(cars, { ...open, category: "suv", fuel: "diesel", transmission: "automatic" })).join() === "tiguan",
  "Birleşik filtre hatalı.",
);
assert(hasDetailFilters(open) === false, "Varsayılan filtre aktif göründü.");
assert(hasDetailFilters({ ...open, fuel: "electric" }) === true, "Yakıt filtresi aktif sayılmadı.");
assert(SEARCH_DEBOUNCE_MS >= 250, "Arama gecikmesi tuş vuruşunu kesmeye yetmez.");

assert(greetingForHour(3) === "İyi geceler", "Gece selamı hatalı.");
assert(greetingForHour(9) === "Günaydın", "Sabah selamı hatalı.");
assert(greetingForHour(15) === "İyi günler", "Öğlen selamı hatalı.");
assert(greetingForHour(21) === "İyi akşamlar", "Akşam selamı hatalı.");
assert(greetingLine(9, "Şeyma") === "Günaydın, Şeyma", "İsimli karşılama hatalı.");
assert(greetingLine(15, null) === "İyi günler", "İsimsiz karşılama hatalı.");

const root = process.cwd();
const home = fs.readFileSync(path.join(root, "src/features/cars/HomeScreen.tsx"), "utf8");
const card = fs.readFileSync(path.join(root, "src/features/cars/CarCard.tsx"), "utf8");
assert(home.includes("<FlashList"), "Araç listesi FlashList değil.");
assert(!home.includes("ScrollView"), "Araç listesi ScrollView kullanıyor.");
assert(home.includes("useDebouncedValue(query, SEARCH_DEBOUNCE_MS)"), "Arama debounce kullanmıyor.");
assert(home.includes("}, [attempt]);"), "Liste arama metnine bağlı yeniden çekiliyor.");
assert(!home.includes("fetchCarCatalog(controller.signal, query)"), "Arama her tuşta sorguya gidiyor.");
assert(card.includes('cachePolicy="memory-disk"'), "Araç görseli önbelleğe alınmıyor.");
assert(fs.readFileSync(path.join(root, "src/features/cars/api.ts"), "utf8").includes('eq("listing_status", "approved")'), "Katalog onaysız ilanı da çekiyor.");

console.log("PASS faz 4 katalog filtreleri, karşılama ve liste sözleşmesi");
