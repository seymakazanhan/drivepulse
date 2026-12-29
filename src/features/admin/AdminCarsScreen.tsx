import { useCallback, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { colors } from "../../theme/tokens";
import { formatDailyPrice } from "../cars/labels";
import { listingLabel } from "../listings/present";

import { deleteAdminCar, fetchAdminCars, type AdminCar } from "./api";
import { ADMIN_LOAD_ERROR } from "./errors";
import { adminHref } from "./path";

export function AdminCarsScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [cars, setCars] = useState<AdminCar[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchAdminCars(controller.signal)
      .then((rows) => {
        setCars(rows);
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
        <Text className="flex-1 font-heading text-2xl text-ink">Filo</Text>
      </View>
      <View className="px-4 pb-4">
        <PremiumButton label="Araç ekle" onPress={() => router.push(adminHref("car-edit"))} />
      </View>
      {loading ? <View className="mx-4 h-24 rounded-2xl bg-slate-800" /> : null}
      {error ? <Text className="px-4 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={cars}
        keyExtractor={(item) => item.id}
        estimatedItemSize={140}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        renderItem={({ item }) => (
          <View className="px-4 pb-3">
            <GlassCard>
              <View className="gap-3">
                <Text className="font-heading text-lg text-ink">
                  {item.brand} {item.model}
                </Text>
                <Text className="font-body text-sm text-muted">
                  {item.year} · {formatDailyPrice(item.dailyPrice)}
                </Text>
                <Text className="font-body text-sm text-muted">
                  {item.ownerId ? "Sahip ilanı" : "Filo"} · {listingLabel(item.listingStatus)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/[panel]/car-edit", params: { panel: adminHref().slice(1), id: item.id } })}
                  className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                >
                  <Text className="font-body-medium text-base text-ink">Düzenle</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void deleteAdminCar(item.id)
                      .then(() => setCars((current) => current.filter((car) => car.id !== item.id)))
                      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
                  }}
                  className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                >
                  <Text className="font-body-medium text-base text-urgency-stop">Listeden kaldır</Text>
                </Pressable>
              </View>
            </GlassCard>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
