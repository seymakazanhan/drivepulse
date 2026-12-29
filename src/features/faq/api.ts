import { getSupabase, SupabaseConfigError } from "../../services/supabase";
import type { FaqItemRow, FaqQuestionRow, FaqQuestionSource, FaqQuestionStatus, FaqTopicId } from "../../services/database.types";
import { FAQ, type FaqItem } from "../support/faq";

import { FAQ_AUTH, FAQ_LOAD_ERROR, FAQ_SAVE_ERROR, FAQ_SEND_ERROR, faqFailure, isFriendlyFaqError } from "./errors";
import { faqAskSchema, faqItemDraftSchema, questionKey, type FaqAskInput, type FaqItemDraft } from "./schema";

export type PublishedFaq = FaqItem;

export type FaqQuestion = {
  id: string;
  userId: string;
  source: FaqQuestionSource;
  carId: string | null;
  body: string;
  status: FaqQuestionStatus;
  faqItemId: string | null;
  createdAt: string;
};

export type GroupedFaqQuestion = {
  key: string;
  body: string;
  count: number;
  source: FaqQuestionSource;
  ids: string[];
  latestAt: string;
};

export type AdminFaqItem = FaqItem & {
  published: boolean;
  sortOrder: number;
};

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function rethrow(error: unknown, fallback: string): never {
  if (error instanceof SupabaseConfigError || isAbort(error)) {
    throw error;
  }
  if (error instanceof Error && isFriendlyFaqError(error.message)) {
    throw error;
  }
  throw new Error(fallback);
}

function toFaqItem(row: Pick<FaqItemRow, "id" | "topic" | "question" | "answer">): FaqItem {
  return {
    id: row.id,
    topic: row.topic,
    question: row.question,
    answer: row.answer,
  };
}

export async function fetchPublishedFaq(signal?: AbortSignal): Promise<PublishedFaq[]> {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from("faq_items")
      .select("id, topic, question, answer, sort_order")
      .eq("published", true)
      .order("sort_order", { ascending: true });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(faqFailure(error, FAQ_LOAD_ERROR));
    }
    const rows = (data ?? []).map((row) => toFaqItem(row));
    return rows.length > 0 ? rows : FAQ;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    return FAQ;
  }
}

export async function sendFaqQuestion(input: FaqAskInput, signal?: AbortSignal): Promise<void> {
  try {
    const parsed = faqAskSchema.safeParse(input);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message ?? FAQ_SEND_ERROR);
    }
    const supabase = getSupabase();
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (sessionError || !userId) {
      throw new Error(FAQ_AUTH);
    }
    let query = supabase.from("faq_questions").insert({
      user_id: userId,
      source: parsed.data.source,
      car_id: parsed.data.carId,
      body: parsed.data.body,
    });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { error } = await query;
    if (error) {
      throw new Error(faqFailure(error, FAQ_SEND_ERROR));
    }
  } catch (error) {
    rethrow(error, FAQ_SEND_ERROR);
  }
}

export async function fetchOwnFaqQuestions(signal?: AbortSignal): Promise<FaqQuestion[]> {
  try {
    const supabase = getSupabase();
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) {
      return [];
    }
    let query = supabase
      .from("faq_questions")
      .select("id, user_id, source, car_id, body, status, faq_item_id, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(faqFailure(error, FAQ_LOAD_ERROR));
    }
    return (data ?? []).map(mapQuestion);
  } catch (error) {
    rethrow(error, FAQ_LOAD_ERROR);
  }
}

function mapQuestion(row: FaqQuestionRow): FaqQuestion {
  return {
    id: row.id,
    userId: row.user_id,
    source: row.source,
    carId: row.car_id,
    body: row.body,
    status: row.status,
    faqItemId: row.faq_item_id,
    createdAt: row.created_at,
  };
}

export async function fetchAdminFaqItems(signal?: AbortSignal): Promise<AdminFaqItem[]> {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from("faq_items")
      .select("id, topic, question, answer, published, sort_order")
      .order("sort_order", { ascending: true });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(FAQ_LOAD_ERROR);
    }
    return (data ?? []).map((row) => ({
      ...toFaqItem(row),
      published: row.published,
      sortOrder: row.sort_order,
    }));
  } catch (error) {
    rethrow(error, FAQ_LOAD_ERROR);
  }
}

export async function fetchAdminFaqQuestions(signal?: AbortSignal): Promise<FaqQuestion[]> {
  try {
    const supabase = getSupabase();
    let query = supabase
      .from("faq_questions")
      .select("id, user_id, source, car_id, body, status, faq_item_id, created_at")
      .order("created_at", { ascending: false });
    if (signal) {
      query = query.abortSignal(signal);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(FAQ_LOAD_ERROR);
    }
    return (data ?? []).map(mapQuestion);
  } catch (error) {
    rethrow(error, FAQ_LOAD_ERROR);
  }
}

export function groupOpenQuestions(rows: FaqQuestion[]): GroupedFaqQuestion[] {
  const groups = new Map<string, GroupedFaqQuestion>();
  for (const row of rows) {
    if (row.status !== "open") {
      continue;
    }
    const key = questionKey(row.body);
    const current = groups.get(key);
    if (!current) {
      groups.set(key, {
        key,
        body: row.body,
        count: 1,
        source: row.source,
        ids: [row.id],
        latestAt: row.createdAt,
      });
      continue;
    }
    current.count += 1;
    current.ids.push(row.id);
    if (row.createdAt > current.latestAt) {
      current.latestAt = row.createdAt;
      current.body = row.body;
      current.source = row.source;
    }
  }
  return [...groups.values()].sort((left, right) => right.count - left.count || right.latestAt.localeCompare(left.latestAt));
}

export async function saveAdminFaqItem(draft: FaqItemDraft, id?: string): Promise<string> {
  try {
    const parsed = faqItemDraftSchema.safeParse(draft);
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message ?? FAQ_SAVE_ERROR);
    }
    const payload = {
      topic: parsed.data.topic,
      question: parsed.data.question.endsWith("?") ? parsed.data.question : `${parsed.data.question}?`,
      answer: parsed.data.answer,
      published: parsed.data.published,
    };
    const supabase = getSupabase();
    if (id) {
      const { error } = await supabase.from("faq_items").update(payload).eq("id", id);
      if (error) {
        throw new Error(FAQ_SAVE_ERROR);
      }
      return id;
    }
    const { data, error } = await supabase.from("faq_items").insert({ ...payload, sort_order: 200 }).select("id").single();
    if (error || !data?.id) {
      throw new Error(FAQ_SAVE_ERROR);
    }
    return data.id;
  } catch (error) {
    rethrow(error, FAQ_SAVE_ERROR);
  }
}

export async function setFaqQuestionStatus(ids: string[], status: FaqQuestionStatus, faqItemId?: string | null): Promise<void> {
  try {
    const { error } = await getSupabase()
      .from("faq_questions")
      .update({ status, faq_item_id: faqItemId ?? null })
      .in("id", ids);
    if (error) {
      throw new Error(FAQ_SAVE_ERROR);
    }
  } catch (error) {
    rethrow(error, FAQ_SAVE_ERROR);
  }
}

export function topicFromSource(source: FaqQuestionSource): FaqTopicId {
  return source === "ai" ? "translator" : "rental";
}
