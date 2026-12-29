import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { UrgencyBadge } from "../../components/ui/UrgencyBadge";
import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { formatStamp } from "../checkout/present";

import { FIND_NEARBY_LABEL } from "../places/copy";
import { guideParams } from "../places/params";
import { SEND_REPORT_LABEL } from "../support/copy";

import { fetchDiagnostics } from "./api";
import { DIAGNOSTICS_LOAD_ERROR } from "./errors";
import { mediaLabel, serviceLabel, urgencyLevel, type DiagnosticItem } from "./history";

type LoadState = { status: "loading" } | { status: "ready" } | { status: "error"; message: string };

function messageOf(error: unknown): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return DIAGNOSTICS_LOAD_ERROR;
}

export function HistoryScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [items, setItems] = useState<DiagnosticItem[]>([]);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setAttempt((value) => value + 1);
    }, []),
  );

  useEffect(() => {
    if (attempt === 0) {
      return;
    }
    const controller = new AbortController();
    setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));
    fetchDiagnostics(controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) {
          return;
        }
        setItems(rows);
        setLoad({ status: "ready" });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setLoad({ status: "error", message: messageOf(error) });
      });
    return () => controller.abort();
  }, [attempt]);

  const renderItem = useCallback(({ item }: { item: DiagnosticItem }) => {
    const car = item.brand && item.model ? `${item.brand} ${item.model}` : null;
    const serviceType = item.serviceType;
    return (
      <View className="px-4 pb-4">
        <GlassCard>
          <View className="gap-3">
            <View className="flex-row items-center justify-between gap-3">
              <Text className="flex-1 font-body text-sm text-muted">{formatStamp(item.createdAt)}</Text>
              <UrgencyBadge level={urgencyLevel(item.urgency)} />
            </View>
            <Text className="font-heading text-lg text-ink">{item.lightName ?? "Uyarı kaydı"}</Text>
            {car ? <Text className="font-body-medium text-sm text-ink">{car}</Text> : null}
            <Text className="font-body text-sm text-muted">{mediaLabel(item.mediaKind)}</Text>
            <Text className="font-body text-base leading-6 text-ink">{item.explanation}</Text>
            {item.immediateAction ? (
              <Text className="font-body text-sm leading-5 text-muted">Hemen: {item.immediateAction}</Text>
            ) : null}
            {serviceType ? (
              <Text className="font-body-medium text-sm text-ink">Önerilen yer: {serviceLabel(serviceType)}</Text>
            ) : null}
            {serviceType ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: "/guide",
                    params: guideParams({
                      serviceType,
                      psi: item.psi,
                      brand: item.brand,
                      model: item.model,
                      action: item.immediateAction,
                      title: item.lightName,
                    }),
                  })
                }
                className="items-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover"
              >
                <Text className="font-heading-semibold text-base text-onAccent">{FIND_NEARBY_LABEL}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: "/support", params: { diagnosticId: item.id } })}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">{SEND_REPORT_LABEL}</Text>
            </Pressable>
          </View>
        </GlassCard>
      </View>
    );
  }, [router]);

  let body: ReactNode;
  if (load.status === "loading" && items.length === 0) {
    body = (
      <View className="gap-4 px-4">
        <View className="h-36 rounded-2xl bg-slate-800" />
        <View className="h-36 rounded-2xl bg-slate-800" />
      </View>
    );
  } else if (load.status === "error" && items.length === 0) {
    body = (
      <View className="gap-4 px-4">
        <Text className="font-body text-base leading-6 text-muted">{load.message}</Text>
        <Pressable accessibilityRole="button" onPress={reload} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
        </Pressable>
      </View>
    );
  } else {
    body = (
      <FlashList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        estimatedItemSize={220}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
        ListEmptyComponent={
          <View className="px-4">
            <Text className="font-body text-base leading-6 text-muted">
              Henüz kayıtlı bir teşhisin yok. AI Arıza Tercümanı bir uyarı okuduğunda veya motor sesini dinlediğinde burada, en yeni kayıt üstte görünür.
            </Text>
          </View>
        }
      />
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-3 px-4 pb-2 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace("/");
            }
          }}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">Teşhis geçmişi</Text>
          <Text className="font-body text-sm text-muted">En yeni kayıt üstte</Text>
        </View>
      </View>
      <View className="min-h-0 flex-1 pt-2">{body}</View>
    </SafeAreaView>
  );
}
