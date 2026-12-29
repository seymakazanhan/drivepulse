import { useCallback, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { TextField } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";

import { fetchAdminSupport, replyAdminSupport, type AdminSupport } from "./api";
import { ADMIN_LOAD_ERROR } from "./errors";
import { adminHref } from "./path";

export function AdminSupportScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [rows, setRows] = useState<AdminSupport[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    const controller = new AbortController();
    fetchAdminSupport(controller.signal)
      .then((list) => {
        setRows(list);
        setError(null);
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
    return () => controller.abort();
  }, []);

  useFocusEffect(
    useCallback(() => {
      return reload();
    }, [reload]),
  );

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
        <Text className="font-heading text-2xl text-ink">Destek kutusu</Text>
      </View>
      {error ? <Text className="px-4 pb-3 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={rows}
        keyExtractor={(item) => item.id}
        estimatedItemSize={260}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        ListEmptyComponent={<Text className="px-4 font-body text-base text-muted">Açık destek kaydı yok.</Text>}
        renderItem={({ item }) => (
          <View className="px-4 pb-3">
            <GlassCard>
              <View className="gap-3">
                <Text className="font-body text-sm text-muted">{item.status}</Text>
                <Text className="font-body text-base leading-6 text-ink">{item.body}</Text>
                {item.adminReply ? <Text className="font-body text-sm text-ink">Yanıt: {item.adminReply}</Text> : null}
                <TextField
                  label="Yanıt"
                  value={drafts[item.id] ?? item.adminReply ?? ""}
                  onChangeText={(value) => setDrafts((current) => ({ ...current, [item.id]: value }))}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void replyAdminSupport(item.id, "resolved", drafts[item.id] ?? item.adminReply ?? "Talebin alındı.")
                      .then(() => reload())
                      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
                  }}
                  className="items-center rounded-2xl bg-accent px-4 py-3 hover:bg-accentHover"
                >
                  <Text className="font-heading-semibold text-base text-onAccent">Yanıtla ve kapat</Text>
                </Pressable>
              </View>
            </GlassCard>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
