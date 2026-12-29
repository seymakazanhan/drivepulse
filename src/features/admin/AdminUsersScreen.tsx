import { useCallback, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";
import { licenseLabel } from "../checkout/present";

import { fetchAdminProfiles, type AdminProfile } from "./api";
import { ADMIN_LOAD_ERROR } from "./errors";
import { adminHref } from "./path";
import { roleLabel } from "./roles";

export function AdminUsersScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [rows, setRows] = useState<AdminProfile[]>([]);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      const controller = new AbortController();
      fetchAdminProfiles(controller.signal)
        .then((list) => {
          setRows(list);
          setError(null);
        })
        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
      return () => controller.abort();
    }, []),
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
        <Text className="font-heading text-2xl text-ink">Kullanıcılar</Text>
      </View>
      {error ? <Text className="px-4 pb-3 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={rows}
        keyExtractor={(item) => item.id}
        estimatedItemSize={120}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        renderItem={({ item }) => (
          <View className="px-4 pb-3">
            <GlassCard>
              <View className="gap-1">
                <Text className="font-heading text-lg text-ink">{item.fullName ?? "Adsız hesap"}</Text>
                <Text className="font-body text-sm text-muted">{item.phone ?? "Telefon yok"}</Text>
                <Text className="font-body text-sm text-muted">{licenseLabel(item.licenseStatus)}</Text>
                <Text className="font-body-medium text-sm text-ink">{roleLabel(item.role)}</Text>
              </View>
            </GlassCard>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
