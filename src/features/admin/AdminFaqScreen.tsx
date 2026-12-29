import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { TextField } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";
import {
  fetchAdminFaqItems,
  fetchAdminFaqQuestions,
  groupOpenQuestions,
  saveAdminFaqItem,
  setFaqQuestionStatus,
  topicFromSource,
  type AdminFaqItem,
  type GroupedFaqQuestion,
} from "../faq/api";
import { FAQ_SAVE_ERROR, isFriendlyFaqError } from "../faq/errors";
import { ChoiceRow } from "../listings/ChoiceRow";
import { FAQ_TOPICS, type FaqTopic } from "../support/faq";

import { ADMIN_LOAD_ERROR } from "./errors";
import { adminHref } from "./path";

type Tab = "inbox" | "published";

const SOURCE_LABEL = {
  ai: "AI Tercüman",
  rental: "Kiralama",
  support: "İletişim",
} as const;

export function AdminFaqScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>("inbox");
  const [groups, setGroups] = useState<GroupedFaqQuestion[]>([]);
  const [items, setItems] = useState<AdminFaqItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sourceIds, setSourceIds] = useState<string[]>([]);
  const [topic, setTopic] = useState<FaqTopic>("translator");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [saving, setSaving] = useState(false);

  const reload = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    Promise.all([fetchAdminFaqQuestions(controller.signal), fetchAdminFaqItems(controller.signal)])
      .then(([questions, faq]) => {
        setGroups(groupOpenQuestions(questions));
        setItems(faq);
        setError(null);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR);
        setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useFocusEffect(
    useCallback(() => {
      return reload();
    }, [reload]),
  );

  const published = useMemo(() => items, [items]);

  function startFromGroup(group: GroupedFaqQuestion) {
    setTab("published");
    setEditingId(null);
    setSourceIds(group.ids);
    setTopic(topicFromSource(group.source));
    setQuestion(group.body.endsWith("?") ? group.body : `${group.body}?`);
    setAnswer("");
  }

  function startEdit(item: AdminFaqItem) {
    setEditingId(item.id);
    setSourceIds([]);
    setTopic(item.topic);
    setQuestion(item.question);
    setAnswer(item.answer);
  }

  async function save() {
    if (saving) {
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const id = await saveAdminFaqItem(
        {
          topic,
          question,
          answer,
          published: true,
        },
        editingId ?? undefined,
      );
      if (sourceIds.length > 0) {
        await setFaqQuestionStatus(sourceIds, "added_to_faq", id);
      }
      setEditingId(null);
      setSourceIds([]);
      setQuestion("");
      setAnswer("");
      reload();
    } catch (caught: unknown) {
      setError(caught instanceof Error && isFriendlyFaqError(caught.message) ? caught.message : FAQ_SAVE_ERROR);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-3 px-4 pb-4 pt-2">
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace(adminHref())}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">Sık sorulanlar</Text>
          <Text className="font-body text-sm text-muted">Gelen soruları topla ve SSS'ye ekle</Text>
        </View>
      </View>
      <View className="flex-row gap-2 px-4 pb-3">
        <Pressable
          accessibilityRole="button"
          onPress={() => setTab("inbox")}
          className={`flex-1 items-center rounded-full border px-4 py-3 ${tab === "inbox" ? "border-secondary bg-secondary" : "border-slate-800"}`}
        >
          <Text className={`font-body-medium text-sm ${tab === "inbox" ? "text-onSecondary" : "text-ink"}`}>Gelen sorular</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setTab("published")}
          className={`flex-1 items-center rounded-full border px-4 py-3 ${tab === "published" ? "border-secondary bg-secondary" : "border-slate-800"}`}
        >
          <Text className={`font-body-medium text-sm ${tab === "published" ? "text-onSecondary" : "text-ink"}`}>SSS listesi</Text>
        </Pressable>
      </View>
      {error ? <Text className="px-4 pb-3 font-body text-sm text-muted">{error}</Text> : null}
      {loading ? <View className="mx-4 h-24 rounded-2xl bg-slate-800" /> : null}
      {tab === "inbox" ? (
        <FlashList
          data={groups}
          keyExtractor={(item) => item.key}
          estimatedItemSize={180}
          estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
          ListEmptyComponent={<Text className="px-4 font-body text-base text-muted">Açık soru yok. Kullanıcılar iletişim veya AI ekranından yazınca burada birikir.</Text>}
          renderItem={({ item }) => (
            <View className="px-4 pb-3">
              <GlassCard>
                <View className="gap-3">
                  <Text className="font-body text-sm text-muted">
                    {SOURCE_LABEL[item.source]} · {item.count} kez soruldu
                  </Text>
                  <Text className="font-body text-base leading-6 text-ink">{item.body}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => startFromGroup(item)}
                    className="items-center rounded-2xl bg-accent px-4 py-3 hover:bg-accentHover"
                  >
                    <Text className="font-heading-semibold text-base text-onAccent">SSS'ye ekle</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void setFaqQuestionStatus(item.ids, "dismissed")
                        .then(() => reload())
                        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
                    }}
                    className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                  >
                    <Text className="font-body-medium text-base text-ink">Kapat</Text>
                  </Pressable>
                </View>
              </GlassCard>
            </View>
          )}
        />
      ) : (
        <FlashList
          data={published}
          keyExtractor={(item) => item.id}
          estimatedItemSize={160}
          estimatedListSize={{ width, height: Math.max(height * 0.45, 280) }}
          ListHeaderComponent={
            <View className="gap-3 px-4 pb-4">
              <GlassCard>
                <View className="gap-3">
                  <Text className="font-heading text-lg text-ink">{editingId ? "SSS kaydını düzelt" : "Yeni SSS"}</Text>
                  <ChoiceRow
                    label="Konu"
                    value={topic}
                    options={FAQ_TOPICS.map((item) => ({ id: item.id, label: item.title }))}
                    onChange={setTopic}
                  />
                  <TextField label="Soru" value={question} onChangeText={setQuestion} autoCapitalize="sentences" maxLength={180} />
                  <TextField
                    label="Yanıt"
                    value={answer}
                    onChangeText={setAnswer}
                    autoCapitalize="sentences"
                    maxLength={800}
                    multiline
                  />
                  <PremiumButton label={saving ? "Kaydediliyor…" : "SSS'ye yayınla"} busy={saving} onPress={() => void save()} />
                </View>
              </GlassCard>
            </View>
          }
          ListEmptyComponent={<Text className="px-4 font-body text-base text-muted">Yayında SSS yok.</Text>}
          renderItem={({ item }) => (
            <View className="px-4 pb-3">
              <GlassCard>
                <View className="gap-2">
                  <Text className="font-body text-sm text-muted">
                    {FAQ_TOPICS.find((topicItem) => topicItem.id === item.topic)?.title} · {item.published ? "Yayında" : "Gizli"}
                  </Text>
                  <Text className="font-heading text-base text-ink">{item.question}</Text>
                  <Text className="font-body text-sm leading-5 text-muted">{item.answer}</Text>
                  <Pressable accessibilityRole="button" onPress={() => startEdit(item)}>
                    <Text className="font-body-medium text-sm text-ink">Düzelt</Text>
                  </Pressable>
                </View>
              </GlassCard>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
