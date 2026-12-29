import { z } from "zod";

const contextSchema = z.object({
  brand: z.string().trim().min(1).max(40),
  model: z.string().trim().min(1).max(40),
  psi: z.coerce.number().finite().gte(28).lte(50),
  carId: z.string().uuid(),
  bookingId: z.string().uuid(),
});

export type MechanicContext = {
  brand: string;
  model: string;
  psi: number;
  carId: string;
  bookingId: string;
};

export function readParam(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw ?? "";
}

export function parseMechanicContext(input: {
  brand?: string;
  model?: string;
  psi?: string;
  carId?: string;
  bookingId?: string;
}): MechanicContext | null {
  const parsed = contextSchema.safeParse(input);
  if (!parsed.success) {
    return null;
  }
  return parsed.data;
}
