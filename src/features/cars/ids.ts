import { z } from "zod";

const carIdSchema = z.string().uuid();

export function parseCarId(value: string | undefined): string | null {
  const parsed = carIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
