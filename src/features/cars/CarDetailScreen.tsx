import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { useFavoritesStore } from "../favorites/store";

import { CAR_DETAIL_ERROR, CAR_DETAIL_MISSING, fetchCarDetail } from "./api";
import { CarGallery } from "./CarGallery";
import { FavoriteButton } from "./FavoriteButton";
import { labelCategory } from "./labels";
import { RentBar } from "./RentBar";
import { RentalTermsCard } from "../rental/RentalTermsCard";
import { stationLabel } from "../rental/terms";
import { SpecGrid } from "./SpecGrid";
import type { CarDetail } from "./types";

type LoadState = { status: "loading" } | { status: "ready" } | { status: "missing" } | { status: "error"; message: string };

function Pulse({ children }: { children: ReactNode }) {
  const opacity = useSharedValue(0.45);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

function DetailSkeleton() {
  return (
    <Pulse>
      <View className="h-80 bg-slate-800" />
      <View className="gap-4 px-4 py-4">
        <View className="h-6 w-2/3 rounded-md bg-slate-800" />
        <View className="h-4 w-1/3 rounded-md bg-slate-800" />
        <View className="flex-row flex-wrap gap-2">
          <View className="h-28 w-[48%] rounded-2xl bg-slate-800" />
          <View className="h-28 w-[48%] rounded-2xl bg-slate-800" />
          <View className="h-28 w-[48%] rounded-2xl bg-slate-800" />
          <View className="h-28 w-[48%] rounded-2xl bg-slate-800" />
        </View>
      </View>
    </Pulse>
  );
}

function BackButton() {
  const router = useRouter();

  return (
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
      className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-background/80"
    >
      <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
    </Pressable>
  );
}

function DetailTopBar({ carId }: { carId: string | null }) {
  const insets = useSafeAreaInsets();

  return (
    <View pointerEvents="box-none" className="absolute left-0 right-0 z-10" style={{ paddingTop: insets.top + 8 }}>
      <View pointerEvents="box-none" className="flex-row items-center justify-between px-4">
        <BackButton />
        {carId ? <FavoriteButton carId={carId} /> : <View className="h-11 w-11" />}
      </View>
    </View>
  );
}

export function CarDetailScreen({ carId }: { carId: string | null }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const notice = useFavoritesStore((state) => state.notice);
  const clearNotice = useFavoritesStore((state) => state.clearNotice);
  const [car, setCar] = useState<CarDetail | null>(null);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    clearNotice();
  }, [carId, clearNotice]);

  useEffect(() => {
    if (!carId) {
      setCar(null);
      setLoad({ status: "missing" });
      return;
    }

    const controller = new AbortController();
    setLoad({ status: "loading" });
    fetchCarDetail(carId, controller.signal)
      .then((next) => {
        if (controller.signal.aborted) {
          return;
        }
        setCar(next);
        setLoad(next ? { status: "ready" } : { status: "missing" });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof SupabaseConfigError
            ? error.message
            : error instanceof Error
              ? error.message
              : CAR_DETAIL_ERROR;
        setCar(null);
        setLoad({ status: "error", message });
      });

    return () => controller.abort();
  }, [attempt, carId]);

  let body: ReactNode;
  if (load.status === "loading") {
    body = <DetailSkeleton />;
  } else if (load.status === "error" || load.status === "missing") {
    const message = load.status === "error" ? load.message : CAR_DETAIL_MISSING;
    body = (
      <View className="gap-4 px-4" style={{ paddingTop: insets.top + 72 }}>
        <Text className="font-body text-base leading-6 text-muted">{message}</Text>
        {load.status === "error" ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAttempt((value) => value + 1)}
            className="items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace("/")}
            className="items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="font-body-medium text-base text-ink">Ana sayfaya dön</Text>
          </Pressable>
        )}
      </View>
    );
  } else if (car) {
    body = (
      <>
        <CarGallery carId={car.id} images={car.imageUrls} title={`${car.brand} ${car.model}`} />
        <View className="gap-6 px-4 py-4">
          <View className="gap-2">
            <Text className="font-heading text-3xl text-ink">
              {car.brand} {car.model}
            </Text>
            <View className="flex-row items-center gap-2">
              <Text className="font-body text-sm text-muted">{car.year}</Text>
              <View className="rounded-full border border-secondary/60 px-3 py-1">
                <Text className="font-body-medium text-xs text-secondary">{labelCategory(car.category)}</Text>
              </View>
            </View>
            <Text className="font-body text-base text-muted">{car.engineType}</Text>
          </View>
          {notice ? <Text className="font-body text-sm leading-5 text-urgency-stop">{notice}</Text> : null}
          <View className="gap-4">
            <Text className="font-heading text-xl text-ink">Teknik özellikler</Text>
            <SpecGrid car={car} />
          </View>
          <View className="gap-4">
            <Text className="font-heading text-xl text-ink">Kiralama</Text>
            <Text className="font-body text-sm leading-5 text-muted">Alış noktası: {stationLabel(car.station)}</Text>
            <RentalTermsCard dailyPrice={car.dailyPrice} category={car.category} />
          </View>
          <View className="gap-4">
            <Text className="font-heading text-xl text-ink">İletişim</Text>
            <GlassCard>
              <View className="gap-3">
                <Text className="font-body text-sm leading-5 text-muted">
                  Bu araç, teslim veya kiralama hakkında soru sorabilirsin. Sık gelen yanıtlar SSS bölümünde durur.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: "/support", params: { carId: car.id, source: "rental" } })
                  }
                  className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                >
                  <Text className="font-body-medium text-base text-ink">Bu araç hakkında sor</Text>
                </Pressable>
              </View>
            </GlassCard>
          </View>
          {car.imageUrls.some((url) => url.includes("wikimedia.org")) ? (
            <Text className="font-body text-xs leading-5 text-muted">Fotoğraflar Wikimedia Commons kaynaklıdır.</Text>
          ) : null}
        </View>
      </>
    );
  } else {
    body = null;
  }

  return (
    <View className="flex-1 bg-background">
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
        {body}
      </ScrollView>
      {car && load.status === "ready" ? (
        <RentBar
          dailyPrice={car.dailyPrice}
          onPress={() => router.push({ pathname: "/booking", params: { carId: car.id } })}
        />
      ) : null}
      <DetailTopBar carId={carId} />
    </View>
  );
}
