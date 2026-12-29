import { z } from "zod";

export const bookingDraftSchema = z
  .object({
    carId: z.string().uuid(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    totalAmount: z.number().positive().finite().max(999_999.99),
    fulfillment: z.enum(["pickup", "delivery"]),
    deliveryAddress: z.string().trim().max(180).nullable(),
  })
  .refine((draft) => {
    const start = Date.parse(draft.startsAt);
    const end = Date.parse(draft.endsAt);
    return Number.isFinite(start) && Number.isFinite(end) && end > start;
  })
  .refine((draft) => Math.abs(draft.totalAmount * 100 - Math.round(draft.totalAmount * 100)) < 1e-6)
  .refine((draft) => (draft.fulfillment === "pickup" ? draft.deliveryAddress == null : (draft.deliveryAddress?.length ?? 0) >= 10));

export type BookingDraft = z.infer<typeof bookingDraftSchema>;
