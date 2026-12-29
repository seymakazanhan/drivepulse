import { z } from "zod";

import type { FaqQuestionSource, FaqTopicId } from "../../services/database.types";

export const FAQ_QUESTION_MIN = 8;
export const FAQ_QUESTION_MAX = 500;
export const FAQ_ITEM_QUESTION_MIN = 8;
export const FAQ_ITEM_QUESTION_MAX = 180;
export const FAQ_ITEM_ANSWER_MIN = 24;
export const FAQ_ITEM_ANSWER_MAX = 800;

export const faqTopicSchema = z.enum(["rental", "insurance", "translator"]);
export const faqSourceSchema = z.enum(["ai", "rental", "support"]);

export const faqAskSchema = z.object({
  body: z
    .string()
    .trim()
    .min(FAQ_QUESTION_MIN, "Sorunu en az 8 karakterle yaz.")
    .max(FAQ_QUESTION_MAX, "Soru 500 karakteri geçmesin."),
  source: faqSourceSchema,
  carId: z.string().uuid().nullable(),
});

export const faqItemDraftSchema = z.object({
  topic: faqTopicSchema,
  question: z
    .string()
    .trim()
    .min(FAQ_ITEM_QUESTION_MIN, "Soru en az 8 karakter olsun.")
    .max(FAQ_ITEM_QUESTION_MAX, "Soru 180 karakteri geçmesin."),
  answer: z
    .string()
    .trim()
    .min(FAQ_ITEM_ANSWER_MIN, "Yanıt en az 24 karakter olsun.")
    .max(FAQ_ITEM_ANSWER_MAX, "Yanıt 800 karakteri geçmesin."),
  published: z.boolean(),
});

export type FaqAskInput = {
  body: string;
  source: FaqQuestionSource;
  carId: string | null;
};

export type FaqItemDraft = {
  topic: FaqTopicId;
  question: string;
  answer: string;
  published: boolean;
};

export function questionKey(body: string): string {
  return body.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
}
