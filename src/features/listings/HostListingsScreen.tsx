import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { colors } from "../../theme/tokens";
import { formatDailyPrice } from "../cars/labels";
import type { ListingStatus } from "../../services/database.types";

import { deleteOwnListing, fetchOwnListings, pauseOwnListing, resumeOwnListing, type OwnListing } from "./api";
import { ChoiceRow } from "./ChoiceRow";
import { LISTING_LOAD_ERROR } from "./errors";
import { splitImageUrls } from "./payload";
import { listingHint, listingLabel, listingTone } from "./present";

type StatusFilter = "all" | ListingStatus;

function toneClass(tone: "safe" | "caution" | "stop"): string {
  if (tone === "safe") {
    return "text-urgency-safe";
  }
  if (tone === "caution") {
    return "text-urgency-caution";
  }
  return "text-urgency-stop";
}

export function HostListingsScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [rows, setRows] = useState<OwnListing[]>([]);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const visible = useMemo(
    () => (filter === "all" ? rows : rows.filter((row) => row.listingStatus === filter)),
    [filter, rows],
  );

  const reload = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchOwnListings(controller.signal)
      .then((list) => {
        setRows(list);
        setError(null);
        setLoading(false);
      })
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : LISTING_LOAD_ERROR);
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
          onPress={() => router.replace("/")}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">Araçlarım</Text>
          <Text className="font-body text-sm text-muted">Tek araç veya galeri listesi ekle. Onaydan sonra vitrinde görünür.</Text>
        </View>
      </View>
      <View className="gap-3 px-4 pb-4">
        <PremiumButton label="Araç ekle" onPress={() => router.push("/host/car-edit")} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/host/bulk")}
          className="items-center rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Text className="font-body-medium text-base text-ink">Toplu araç ekle</Text>
        </Pressable>
        {rows.length > 0 ? (
          <ChoiceRow
            label="İlan durumu"
            value={filter}
            options={[
              { id: "all", label: "Tümü" },
              { id: "pending", label: "Onay bekleyen" },
              { id: "approved", label: "Yayında" },
              { id: "paused", label: "Kapalı" },
              { id: "rejected", label: "Reddedilen" },
            ]}
            onChange={setFilter}
          />
        ) : null}
      </View>
      {loading ? <View className="mx-4 h-24 rounded-2xl bg-slate-800" /> : null}
      {error ? <Text className="px-4 pb-3 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={visible}
        keyExtractor={(item) => item.id}
        estimatedItemSize={320}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        ListEmptyComponent={
          loading ? null : (
            <Text className="px-4 font-body text-base leading-6 text-muted">
              {rows.length === 0
                ? "Henüz ilanın yok. Tek araç ekle veya galeri listesini toplu yükle."
                : "Bu durumda ilan yok. Filtreyi Tümü yapıp yeniden bak."}
            </Text>
          )
        }
        renderItem={({ item }) => {
          const cover = splitImageUrls(item.imageUrls)[0];
          return (
            <View className="px-4 pb-3">
              <GlassCard>
                <View className="gap-3">
                  {cover ? (
                    <Image
                      source={{ uri: cover }}
                      style={{ width: "100%", height: 140 }}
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
                    {item.year} · {formatDailyPrice(item.dailyPrice)}
                  </Text>
                  <Text className={`font-body-medium text-sm ${toneClass(listingTone(item.listingStatus))}`}>
                    {listingLabel(item.listingStatus)}
                  </Text>
                  <Text className="font-body text-sm leading-5 text-muted">{listingHint(item.listingStatus, item.listingNote)}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: "/host/car-edit", params: { id: item.id } })}
                    className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                  >
                    <Text className="font-body-medium text-base text-ink">Düzenle</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: "/host/car-edit", params: { copyFrom: item.id } })}
                    className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                  >
                    <Text className="font-body-medium text-base text-ink">Kopyala</Text>
                  </Pressable>
                  {item.listingStatus === "approved" || item.listingStatus === "pending" ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void pauseOwnListing(item.id)
                          .then(() => reload())
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : LISTING_LOAD_ERROR));
                      }}
                      className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                    >
                      <Text className="font-body-medium text-base text-ink">Yayından al</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void resumeOwnListing(item.id)
                          .then(() => reload())
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : LISTING_LOAD_ERROR));
                      }}
                      className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                    >
                      <Text className="font-body-medium text-base text-ink">Yeniden onaya gönder</Text>
                    </Pressable>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void deleteOwnListing(item.id)
                        .then(() => setRows((current) => current.filter((row) => row.id !== item.id)))
                        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : LISTING_LOAD_ERROR));
                    }}
                    className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                  >
                    <Text className="font-body-medium text-base text-urgency-stop">İlanı sil</Text>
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
