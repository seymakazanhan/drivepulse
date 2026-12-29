import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { FAVORITES_LOAD_ERROR, fetchFavoriteCars } from "../cars/api";
import { CarCard } from "../cars/CarCard";
import { CarSkeleton } from "../cars/CarSkeleton";
import type { CarSummary } from "../cars/types";
import { useAuthStore } from "../auth/store";

import { useFavoritesStore } from "./store";

type LoadState = { status: "loading" } | { status: "ready" } | { status: "error"; message: string };

export function FavoritesScreen() {
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const revision = useFavoritesStore((state) => state.revision);
  const notice = useFavoritesStore((state) => state.notice);
  const { width, height } = useWindowDimensions();
  const [cars, setCars] = useState<CarSummary[]>([]);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const request = useRef(0);

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!userId) {
      setCars([]);
      setLoad({ status: "error", message: FAVORITES_LOAD_ERROR });
      return;
    }

    const token = ++request.current;
    const controller = new AbortController();
    setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));

    fetchFavoriteCars(userId, controller.signal)
      .then((rows) => {
        if (token !== request.current || controller.signal.aborted) {
          return;
        }
        setCars(rows);
        setLoad({ status: "ready" });
      })
      .catch((error: unknown) => {
        if (token !== request.current || controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof SupabaseConfigError
            ? error.message
            : error instanceof Error
              ? error.message
              : FAVORITES_LOAD_ERROR;
        setLoad({ status: "error", message });
      });

    return () => controller.abort();
  }, [attempt, revision, userId]);

  const openCar = useCallback((id: string) => {
    router.push({ pathname: "/car/[id]", params: { id } });
  }, [router]);

  const renderCar = useCallback(
    ({ item }: { item: CarSummary }) => (
      <View className="px-4 pb-2">
        <CarCard car={item} onOpen={openCar} />
      </View>
    ),
    [openCar],
  );

  let body: ReactNode;
  if (load.status === "loading" && cars.length === 0) {
    body = (
      <View className="gap-2 px-4">
        <CarSkeleton />
        <CarSkeleton />
      </View>
    );
  } else if (load.status === "error" && cars.length === 0) {
    body = (
      <View className="gap-4 px-4">
        <Text className="font-body text-base leading-6 text-muted">{load.message}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={reload}
          className="items-center rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
        </Pressable>
      </View>
    );
  } else {
    body = (
      <FlashList
        data={cars}
        keyExtractor={(item) => item.id}
        renderItem={renderCar}
        estimatedItemSize={300}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
        ListEmptyComponent={
          <View className="px-4">
            <Text className="font-body text-base leading-6 text-muted">
              Henüz favori aracın yok. Beğendiğin aracın kalbine dokun.
            </Text>
          </View>
        }
      />
    );
  }

  const status =
    load.status === "loading" && cars.length === 0 ? "Favoriler yükleniyor" : load.status === "ready" ? `${cars.length} araç` : "Liste alınamadı";

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-3 px-4 pb-4 pt-2">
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
        <Text className="font-heading text-2xl text-ink">Favori Araçlarım</Text>
      </View>
      <Text className="px-4 pb-2 font-body text-sm text-muted">{status}</Text>
      {notice ? <Text className="px-4 pb-2 font-body text-sm leading-5 text-urgency-stop">{notice}</Text> : null}
      {load.status === "error" && cars.length > 0 ? (
        <Text className="px-4 pb-2 font-body text-sm leading-5 text-muted">{load.message}</Text>
      ) : null}
      <View className="min-h-0 flex-1">{body}</View>
    </SafeAreaView>
  );
}
