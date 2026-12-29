import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { serviceLabel } from "../diagnostics/history";

import { fetchNearby } from "./api";
import { guidanceCopy, START_ROUTE_LABEL } from "./copy";
import { isAbortError, isFriendlyPlacesError, PLACES_CANCELLED, PLACES_EMPTY, PLACES_FAILED, PLACES_IMPRECISE, PLACES_MISSING, PLACES_NAV, PLACES_PERMISSION, PLACES_SERVICES } from "./errors";
import type { Fix } from "./fix";
import { readCurrentFix } from "./locate";
import { MapCanvas } from "./MapCanvas";
import { formatDuration, type NearbyPlace } from "./match";
import { startDirections } from "./openMap";
import type { GuideRequest } from "./params";
import { PlaceList } from "./PlaceList";

type Load =
  | { status: "locating" }
  | { status: "denied"; message: string }
  | { status: "searching"; fix: Fix }
  | { status: "empty"; fix: Fix }
  | { status: "error"; message: string; fix: Fix | null }
  | { status: "ready"; fix: Fix; places: NearbyPlace[] };

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (error instanceof Error && isFriendlyPlacesError(error.message)) {
    return error.message;
  }
  return fallback;
}

function fixOf(load: Load): Fix | null {
  if (load.status === "searching" || load.status === "empty" || load.status === "ready" || load.status === "error") {
    return load.fix;
  }
  return null;
}

function PulseCard() {
  const opacity = useSharedValue(0.45);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);

  return (
    <Animated.View style={animatedStyle}>
      <GlassCard>
        <View className="gap-3">
          <View className="h-3 w-24 rounded-full bg-slate-800" />
          <View className="h-4 w-full rounded-md bg-slate-800" />
          <View className="h-4 w-4/5 rounded-md bg-slate-800" />
        </View>
      </GlassCard>
    </Animated.View>
  );
}

export function GuideScreen({ request }: { request: GuideRequest | null }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ status: "locating" });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [navError, setNavError] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!request) {
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setNavError(null);
    setLoad({ status: "locating" });
    let active = true;
    let located: Fix | null = null;
    (async () => {
      try {
        const fix = await readCurrentFix();
        located = fix;
        if (!active) {
          return;
        }
        setLoad({ status: "searching", fix });
        const places = await fetchNearby({
          fix,
          serviceType: request.serviceType,
          brand: request.brand,
          signal: controller.signal,
        });
        if (!active) {
          return;
        }
        if (places.length === 0) {
          setLoad({ status: "empty", fix });
          return;
        }
        setSelectedId(places[0]?.id ?? null);
        setLoad({ status: "ready", fix, places });
      } catch (error) {
        if (!active) {
          return;
        }
        if (controller.signal.aborted || isAbortError(error)) {
          setLoad({ status: "error", fix: located, message: PLACES_CANCELLED });
          return;
        }
        const text = messageOf(error, PLACES_FAILED);
        const denied = text === PLACES_PERMISSION || text === PLACES_SERVICES || text === PLACES_IMPRECISE;
        setLoad(denied ? { status: "denied", message: text } : { status: "error", fix: located, message: text });
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt, request]);

  function retry() {
    setAttempt((value) => value + 1);
  }

  function cancelSearch() {
    abortRef.current?.abort();
  }

  async function navigate(place: NearbyPlace) {
    setNavError(null);
    setNavigating(true);
    try {
      await startDirections(place.latitude, place.longitude);
    } catch (error) {
      setNavError(messageOf(error, PLACES_NAV));
    } finally {
      setNavigating(false);
    }
  }

  const fix = fixOf(load);
  const places = load.status === "ready" ? load.places : [];
  const selected = places.find((place) => place.id === selectedId) ?? places[0] ?? null;
  const subtitle = request?.title ?? (request ? serviceLabel(request.serviceType) : "Teşhis sonucu gerekli");
  const showClosed = places.some((place) => !place.openNow);
  const header =
    request && selected ? (
      <View className="pb-3">
        <GlassCard>
          <View className="gap-2">
            <Text className="font-body text-base leading-6 text-ink">
              {guidanceCopy({
                serviceType: request.serviceType,
                placeName: selected.name,
                distanceMeters: selected.distanceMeters,
                psi: request.psi,
                brand: request.brand,
                model: request.model,
              })}
            </Text>
            <Text className="font-body text-sm text-muted">
              Yaklaşık {formatDuration(selected.durationSeconds)} · {selected.openNow ? "Açık" : "Kapalı"}
            </Text>
            {request.action ? <Text className="font-body text-sm leading-5 text-muted">{request.action}</Text> : null}
            {showClosed ? <Text className="font-body text-sm text-muted">Açık olanlar üstte. Kapalı olanlar işaretli.</Text> : null}
          </View>
        </GlassCard>
      </View>
    ) : null;

  let body = null;
  if (!request) {
    body = (
      <GlassCard>
        <Text className="font-body text-base leading-6 text-ink">{PLACES_MISSING}</Text>
      </GlassCard>
    );
  } else if (load.status === "locating" || load.status === "searching") {
    body = (
      <View className="gap-4">
        <Text className="font-body text-base leading-6 text-muted">
          {load.status === "locating" ? "Konumun alınıyor." : "En yakın açık noktalar aranıyor."}
        </Text>
        <PulseCard />
        <PulseCard />
        <Pressable accessibilityRole="button" onPress={cancelSearch} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">İsteği iptal et</Text>
        </Pressable>
      </View>
    );
  } else if (load.status === "denied" || load.status === "error") {
    body = (
      <View className="gap-4">
        <Text className="font-body text-base leading-6 text-muted">{load.message}</Text>
        <Pressable accessibilityRole="button" onPress={retry} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
        </Pressable>
      </View>
    );
  } else if (load.status === "empty") {
    body = (
      <View className="gap-4">
        <Text className="font-body text-base leading-6 text-muted">{PLACES_EMPTY}</Text>
        <Pressable accessibilityRole="button" onPress={retry} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
        </Pressable>
      </View>
    );
  }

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
              router.replace("/ai-mechanic");
            }
          }}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">En yakın çözüm</Text>
          <Text className="font-body text-sm text-muted" numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>
      <View className="min-h-0 flex-1 gap-4 px-4 pb-4">
        {request && fix ? (
          <View className="h-64 overflow-hidden rounded-2xl border border-slate-800">
            <MapCanvas origin={fix} places={places} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
          </View>
        ) : request && load.status === "locating" ? (
          <View className="h-64 rounded-2xl bg-slate-800" />
        ) : null}
        {load.status === "ready" ? (
          <View className="min-h-0 flex-1">
            <PlaceList places={places} selectedId={selected?.id ?? null} onSelect={setSelectedId} header={header} />
          </View>
        ) : (
          body
        )}
        {selected ? (
          <View className="gap-2">
            {navError ? <Text className="font-body text-sm leading-5 text-muted">{navError}</Text> : null}
            <PremiumButton label={START_ROUTE_LABEL} busy={navigating} onPress={() => void navigate(selected)} />
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
