import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Check, ChevronLeft } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { colors } from "../../theme/tokens";
import { RequireAuth } from "../auth/RequireAuth";
import { formatMoney } from "../booking/pricing";

import { fetchBookingReceipt } from "./api";
import { fulfillmentDetail, fulfillmentLabel } from "./fulfillment";
import { PNR_PATTERN } from "./pnr";
import { formatStamp } from "./present";

function readParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function SuccessMark() {
  const scale = useSharedValue(0.7);
  const opacity = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  useEffect(() => {
    scale.value = withTiming(1, { duration: 420 });
    opacity.value = withTiming(1, { duration: 420 });
  }, [opacity, scale]);

  return (
    <Animated.View style={animatedStyle} className="h-20 w-20 items-center justify-center self-center rounded-full border border-secondary bg-surface">
      <Check color={colors.secondary} size={36} strokeWidth={1.75} />
    </Animated.View>
  );
}

export default function ConfirmationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const pnr = readParam(useLocalSearchParams<{ pnr?: string | string[] }>().pnr);
  const [receipt, setReceipt] = useState<{
    pnr: string;
    brand: string;
    model: string;
    pickup: Date;
    dropoff: Date;
    total: number;
    fulfillment: "pickup" | "delivery";
    deliveryAddress: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!pnr || !PNR_PATTERN.test(pnr)) {
      setLoading(false);
      setReceipt(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetchBookingReceipt(pnr, controller.signal)
      .then((row) => {
        if (!controller.signal.aborted) {
          setReceipt(row);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setReceipt(null);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [pnr]);

  function home() {
    router.replace("/");
  }

  return (
    <RequireAuth>
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <View className="flex-row items-center gap-2 px-4 py-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ana sayfa"
            onPress={home}
            className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
          >
            <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
          </Pressable>
          <Text className="font-heading text-2xl text-ink">Rezervasyon</Text>
        </View>
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingBottom: Math.max(insets.bottom, 16) }}
        >
          <View className="gap-4 px-4 py-4">
            {loading ? (
              <View className="h-40 rounded-2xl bg-slate-800" />
            ) : receipt ? (
              <View className="gap-4">
                <SuccessMark />
                <GlassCard>
                  <View className="gap-4">
                    <View className="gap-1">
                      <Text className="text-center font-heading text-2xl text-ink">Rezervasyonun oluştu</Text>
                      <Text className="text-center font-body text-sm leading-5 text-muted">
                        iyzico ödemesi onaylandı. Kart bilgin saklanmadı.
                      </Text>
                    </View>
                    <View className="gap-1">
                      <Text className="text-center font-body text-sm text-muted">Rezervasyon kodu</Text>
                      <Text selectable className="text-center font-heading text-3xl tracking-wide text-ink">
                        {receipt.pnr}
                      </Text>
                    </View>
                    <View className="h-px bg-slate-800" />
                    <Text className="text-center font-body-medium text-base text-ink">
                      {receipt.brand} {receipt.model}
                    </Text>
                    <Text className="text-center font-body text-sm leading-5 text-muted">
                      {formatStamp(receipt.pickup)} → {formatStamp(receipt.dropoff)}
                    </Text>
                    <Text className="text-center font-body-medium text-sm text-ink">{fulfillmentLabel(receipt.fulfillment)}</Text>
                    <Text className="text-center font-body text-sm leading-5 text-muted">
                      {fulfillmentDetail(receipt.fulfillment, receipt.deliveryAddress)}
                    </Text>
                    <Text className="text-center font-heading text-xl text-secondary">{formatMoney(receipt.total)}</Text>
                  </View>
                </GlassCard>
                <PremiumButton label="Ana sayfaya dön" onPress={home} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.replace("/bookings")}
                  className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                >
                  <Text className="font-body-medium text-base text-ink">Rezervasyonlarım</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/support", params: { source: "rental" } })}
                  className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                >
                  <Text className="font-body-medium text-base text-ink">İletişim ve SSS</Text>
                </Pressable>
              </View>
            ) : (
              <GlassCard>
                <View className="gap-4">
                  <Text className="font-body text-base leading-6 text-muted">Onay bilgisi okunamadı. Ana sayfadan devam edebilirsin.</Text>
                  <PremiumButton label="Ana sayfaya dön" onPress={home} />
                </View>
              </GlassCard>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </RequireAuth>
  );
}
