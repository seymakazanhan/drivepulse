import { carDraftSchema, EMPTY_CAR, type CarDraft } from "../admin/schema";

export const BULK_LISTING_MAX = 15;

export const BULK_CSV_SAMPLE = [
  "marka;model;yil;kategori;gunluk_ucret;yakit;vites;lastik_psi;motor;beygir;tuketim;menzil;koltuk;bagaj",
  "Renault;Clio;2023;ekonomik;1850;benzin;manuel;32;1.0 TCe;90;5.8;;5;390",
  "Hyundai;Ioniq 5;2024;elektrikli;6100;elektrik;otomatik;36;Elektrik;229;;480;5;530",
].join("\n");

const HEADER_ALIASES: Record<string, keyof CarDraft | "skip"> = {
  marka: "brand",
  brand: "brand",
  model: "model",
  yil: "year",
  year: "year",
  kategori: "category",
  category: "category",
  gunluk_ucret: "dailyPrice",
  gunlukucret: "dailyPrice",
  fiyat: "dailyPrice",
  daily_price: "dailyPrice",
  dailyprice: "dailyPrice",
  yakit: "fuelType",
  fuel: "fuelType",
  fuel_type: "fuelType",
  fueltype: "fuelType",
  vites: "transmission",
  transmission: "transmission",
  lastik_psi: "tirePressurePsi",
  lastik: "tirePressurePsi",
  psi: "tirePressurePsi",
  tire_pressure_psi: "tirePressurePsi",
  motor: "engineType",
  engine: "engineType",
  engine_type: "engineType",
  beygir: "powerHp",
  hp: "powerHp",
  power_hp: "powerHp",
  tuketim: "fuelConsumption",
  consumption: "fuelConsumption",
  menzil: "electricRange",
  range: "electricRange",
  koltuk: "seats",
  seats: "seats",
  bagaj: "trunkLiters",
  trunk: "trunkLiters",
  trunk_liters: "trunkLiters",
};

export type BulkDraftRow = {
  key: string;
  line: number;
  draft: CarDraft;
  error: string | null;
};

function foldHeader(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase("tr-TR")
    .replaceAll("ı", "i")
    .replaceAll("ü", "u")
    .replaceAll("ö", "o")
    .replaceAll("ş", "s")
    .replaceAll("ç", "c")
    .replaceAll("ğ", "g")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }
    if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

function detectDelimiter(headerLine: string): string {
  const commas = (headerLine.match(/,/g) ?? []).length;
  const semis = (headerLine.match(/;/g) ?? []).length;
  return semis > commas ? ";" : ",";
}

function mapCategory(value: string): CarDraft["category"] | null {
  const folded = foldHeader(value);
  if (folded === "ekonomik" || folded === "economic") {
    return "economic";
  }
  if (folded === "suv") {
    return "suv";
  }
  if (folded === "luks" || folded === "luxury") {
    return "luxury";
  }
  if (folded === "elektrikli" || folded === "electric") {
    return "electric";
  }
  return null;
}

function mapFuel(value: string): CarDraft["fuelType"] | null {
  const folded = foldHeader(value);
  if (folded === "benzin" || folded === "gasoline") {
    return "gasoline";
  }
  if (folded === "dizel" || folded === "diesel") {
    return "diesel";
  }
  if (folded === "hibrit" || folded === "hybrid") {
    return "hybrid";
  }
  if (folded === "elektrik" || folded === "elektrikli" || folded === "electric") {
    return "electric";
  }
  return null;
}

function mapTransmission(value: string): CarDraft["transmission"] | null {
  const folded = foldHeader(value);
  if (folded === "otomatik" || folded === "automatic") {
    return "automatic";
  }
  if (folded === "manuel" || folded === "manual") {
    return "manual";
  }
  return null;
}

export function parseBulkCsv(text: string): { rows: BulkDraftRow[]; error: string | null } {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { rows: [], error: "Başlık satırı ve en az bir araç satırı gerekli." };
  }
  const delimiter = detectDelimiter(lines[0] ?? "");
  const headers = splitCsvLine(lines[0] ?? "", delimiter).map(foldHeader);
  const mapped = headers.map((header) => HEADER_ALIASES[header] ?? null);
  if (!mapped.includes("brand") || !mapped.includes("model") || !mapped.includes("dailyPrice")) {
    return { rows: [], error: "Başlıkta marka, model ve gunluk_ucret sütunları olmalı." };
  }
  const body = lines.slice(1);
  if (body.length > BULK_LISTING_MAX) {
    return { rows: [], error: `Tek seferde en fazla ${BULK_LISTING_MAX} araç yükleyebilirsin.` };
  }

  const rows = body.map((line, index) => {
    const cells = splitCsvLine(line, delimiter);
    const draft: CarDraft = { ...EMPTY_CAR };
    let mapError: string | null = null;
    mapped.forEach((field, cellIndex) => {
      if (!field || field === "skip") {
        return;
      }
      const raw = cells[cellIndex] ?? "";
      if (field === "category") {
        const category = mapCategory(raw);
        if (!category) {
          mapError = "Kategori ekonomik, suv, lüks veya elektrikli olmalı.";
          return;
        }
        draft.category = category;
        return;
      }
      if (field === "fuelType") {
        const fuel = mapFuel(raw);
        if (!fuel) {
          mapError = "Yakıt benzin, dizel, hibrit veya elektrik olmalı.";
          return;
        }
        draft.fuelType = fuel;
        return;
      }
      if (field === "transmission") {
        const transmission = mapTransmission(raw);
        if (!transmission) {
          mapError = "Vites otomatik veya manuel olmalı.";
          return;
        }
        draft.transmission = transmission;
        return;
      }
      if (field === "year" || field === "dailyPrice" || field === "tirePressurePsi" || field === "powerHp" || field === "seats" || field === "trunkLiters") {
        draft[field] = Number(String(raw).replace(",", ".")) || 0;
        return;
      }
      draft[field] = raw;
    });
    if (draft.category === "electric") {
      draft.fuelType = "electric";
    }
    const parsed = carDraftSchema.safeParse({ ...draft, imageUrls: "data:image/jpeg;base64,placeholder" });
    const fieldError = mapError
      ? mapError
      : parsed.success
        ? null
        : (parsed.error.issues.find((issue) => issue.path[0] !== "imageUrls")?.message ?? "Satırdaki araç bilgisi eksik.");
    return {
      key: `csv-${index + 2}`,
      line: index + 2,
      draft,
      error: fieldError,
    };
  });

  return { rows, error: null };
}

export function bulkRowReady(row: BulkDraftRow): boolean {
  if (row.error) {
    return false;
  }
  return carDraftSchema.safeParse(row.draft).success;
}
