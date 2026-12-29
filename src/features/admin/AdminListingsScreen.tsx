import { useCallback, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { TextField } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";
import { formatDailyPrice, labelCategory } from "../cars/labels";
import { splitImageUrls } from "../listings/payload";

import { fetchAdminListings, reviewAdminListing, type AdminListing } from "./api";
import { ADMIN_LOAD_ERROR, ADMIN_SAVE_ERROR } from "./errors";
import { adminHref } from "./path";

export function AdminListingsScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [rows, setRows] = useState<AdminListing[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchAdminListings(controller.signal)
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

  async function review(id: string, status: "approved" | "rejected") {
    try {
      await reviewAdminListing(id, status, notes[id] ?? "");
      setRows((current) => current.filter((row) => row.id !== id));
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : ADMIN_SAVE_ERROR);
    }
  }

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
        <Text className="font-heading text-2xl text-ink">İlan onayı</Text>
      </View>
      {loading ? <View className="mx-4 h-24 rounded-2xl bg-slate-800" /> : null}
      {error ? <Text className="px-4 pb-3 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={rows}
        keyExtractor={(item) => item.id}
        estimatedItemSize={420}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        ListEmptyComponent={loading ? null : <Text className="px-4 font-body text-base text-muted">Onay bekleyen ilan yok.</Text>}
        renderItem={({ item }) => {
          const cover = splitImageUrls(item.imageUrls)[0];
          return (
            <View className="px-4 pb-3">
              <GlassCard>
                <View className="gap-3">
                  {cover ? (
                    <Image
                      source={{ uri: cover }}
                      style={{ width: "100%", height: 160 }}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                      recyclingKey={item.id}
                      accessibilityLabel={`${item.brand} ${item.model}`}
                    />
                  ) : null}
                  <Text className="font-heading text-lg text-ink">
                    {item.brand} {item.model}
                  </Text>
                  <Text className="font-body text-sm text-muted">
                    {item.year} · {labelCategory(item.category)} · {formatDailyPrice(item.dailyPrice)}
                  </Text>
                  <Text className="font-body text-sm text-muted">{item.ownerName ?? "Araç sahibi"}</Text>
                  <TextField
                    label="Red nedeni"
                    value={notes[item.id] ?? ""}
                    onChangeText={(value) => setNotes((current) => ({ ...current, [item.id]: value }))}
                    placeholder="Reddedersen sahibine görünecek kısa not"
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void review(item.id, "approved")}
                    className="items-center rounded-2xl bg-accent px-4 py-3 hover:bg-accentHover"
                  >
                    <Text className="font-heading-semibold text-base text-onAccent">Yayına al</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void review(item.id, "rejected")}
                    className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                  >
                    <Text className="font-body-medium text-base text-urgency-stop">Reddet</Text>
                  </Pressable>
                </View>
              </GlassCard>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}
