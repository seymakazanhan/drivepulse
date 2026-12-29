import { z } from "zod";

export const carDraftSchema = z
  .object({
    brand: z.string().trim().min(1).max(40),
    model: z.string().trim().min(1).max(40),
    year: z.coerce.number().int().gte(2015).lte(2030),
    category: z.enum(["economic", "suv", "luxury", "electric"]),
    dailyPrice: z.coerce.number().positive(),
    fuelType: z.enum(["gasoline", "diesel", "hybrid", "electric"]),
    transmission: z.enum(["automatic", "manual"]),
    tirePressurePsi: z.coerce.number().gte(28).lte(50),
    engineType: z.string().trim().min(1).max(80),
    imageUrls: z.string(),
    powerHp: z.coerce.number().int().gte(40).lte(1200),
    fuelConsumption: z.string(),
    electricRange: z.string(),
    seats: z.coerce.number().int().gte(2).lte(9),
    trunkLiters: z.coerce.number().int().gte(50).lte(3000),
  })
  .superRefine((value, ctx) => {
    const urls = value.imageUrls
      .split(/\n+/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (urls.length < 1 || urls.length > 3 || urls.some((url) => !/^https:\/\//.test(url) && !/^data:image\/jpeg;base64,/.test(url))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["imageUrls"], message: "En az bir araç fotoğrafı ekle." });
    }
    if (value.category === "electric") {
      if (value.fuelType !== "electric" || !Number(value.electricRange)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["electricRange"], message: "Elektrikli araçta menzil gerekli." });
      }
    } else if (value.fuelType === "electric" || !Number(value.fuelConsumption)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fuelConsumption"], message: "Yakıt tüketimini yaz." });
    }
  });

export type CarDraft = z.infer<typeof carDraftSchema>;

export const EMPTY_CAR: CarDraft = {
  brand: "",
  model: "",
  year: 2024,
  category: "economic",
  dailyPrice: 1800,
  fuelType: "gasoline",
  transmission: "automatic",
  tirePressurePsi: 32,
  engineType: "",
  imageUrls: "",
  powerHp: 120,
  fuelConsumption: "6.5",
  electricRange: "",
  seats: 5,
  trunkLiters: 400,
};
