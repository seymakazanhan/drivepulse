import { useCallback, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { fetchAdminAuditLogs, type AdminAuditLog } from "./api";
import { ADMIN_LOAD_ERROR } from "./errors";
import { adminHref } from "./path";

function stamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Zaman yok";
  }
  return date.toLocaleString("tr-TR");
}

function brief(value: Record<string, unknown> | null): string {
  if (!value) {
    return "—";
  }
  return JSON.stringify(value);
}

export function AdminAuditScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [rows, setRows] = useState<AdminAuditLog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchAdminAuditLogs(controller.signal)
      .then((list) => {
        setRows(list);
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

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-3 px-4 pb-4 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          onPress={() => router.replace(adminHref())}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Text className="font-heading text-2xl text-ink">İşlem kayıtları</Text>
      </View>
      {loading ? <View className="mx-4 mb-3 h-24 rounded-2xl bg-slate-800" /> : null}
      {error ? <Text className="px-4 pb-3 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={rows}
        keyExtractor={(item) => item.id}
        estimatedItemSize={160}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        ListEmptyComponent={
          loading ? null : <Text className="px-4 font-body text-base text-muted">Henüz kritik işlem kaydı yok.</Text>
        }
        renderItem={({ item }) => (
          <View className="px-4 pb-3">
            <GlassCard>
              <View className="gap-2">
                <Text className="font-heading text-lg text-ink">{item.action}</Text>
                <Text className="font-body text-sm text-muted">
                  {item.entity} · {item.entityId ?? "kayıt yok"}
                </Text>
                <Text className="font-body text-sm text-muted">{stamp(item.createdAt)}</Text>
                <Text className="font-body text-sm text-muted">Kim: {item.actorId ?? "sistem"}</Text>
                <Text className="font-body text-sm leading-5 text-muted">Eski: {brief(item.oldValue)}</Text>
                <Text className="font-body text-sm leading-5 text-muted">Yeni: {brief(item.newValue)}</Text>
              </View>
            </GlassCard>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
