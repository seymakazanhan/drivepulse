import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";
import { formatMoney } from "../booking/pricing";
import { fulfillmentDetail, fulfillmentLabel } from "../checkout/fulfillment";

import { cancelAdminBooking, completeAdminBooking, fetchAdminBookings, fetchOwnRole, type AdminBooking } from "./api";
import { ADMIN_LOAD_ERROR } from "./errors";
import { adminHref } from "./path";
import { isSuperAdminRole } from "./roles";

export function AdminBookingsScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [rows, setRows] = useState<AdminBooking[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [canWrite, setCanWrite] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnRole(controller.signal)
      .then((role) => {
        if (!controller.signal.aborted) {
          setCanWrite(isSuperAdminRole(role));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCanWrite(false);
        }
      });
    return () => controller.abort();
  }, []);

  const reload = useCallback(() => {
    const controller = new AbortController();
    fetchAdminBookings(controller.signal)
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
        <Text className="font-heading text-2xl text-ink">Rezervasyonlar</Text>
      </View>
      {error ? <Text className="px-4 pb-3 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={rows}
        keyExtractor={(item) => item.id}
        estimatedItemSize={150}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        renderItem={({ item }) => (
          <View className="px-4 pb-3">
            <GlassCard>
              <View className="gap-2">
                <Text className="font-heading text-lg text-ink">{item.pnr ?? "Kod yok"}</Text>
                <Text className="font-body text-sm text-muted">
                  {item.status} · {formatMoney(item.totalAmount)}
                </Text>
                <Text className="font-body-medium text-sm text-ink">{fulfillmentLabel(item.fulfillment)}</Text>
                <Text className="font-body text-sm leading-5 text-muted">{fulfillmentDetail(item.fulfillment, item.deliveryAddress)}</Text>
                {canWrite && item.status === "active" ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void completeAdminBooking(item.id)
                          .then(() => reload())
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
                      }}
                      className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                    >
                      <Text className="font-body-medium text-base text-ink">Tamamlandı işaretle</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void cancelAdminBooking(item.id)
                          .then(() => reload())
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
                      }}
                      className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                    >
                      <Text className="font-body-medium text-base text-urgency-stop">Rezervasyonu iptal et</Text>
                    </Pressable>
                  </>
                ) : null}
              </View>
            </GlassCard>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
