import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";

import { cancelTrip, fetchTrips } from "./api";
import { CANCEL_FAILED, TRIPS_LOAD_ERROR } from "./errors";
import { decorateTrip, emptyTrips, mechanicRoute, tripsForTab, type DecoratedTrip, type TripRecord, type TripTab } from "./model";
import { TripCard } from "./TripCard";

const TABS: { id: TripTab; label: string }[] = [
  { id: "active", label: "Aktif" },
  { id: "past", label: "Geçmiş" },
  { id: "cancelled", label: "İptal" },
];

type LoadState = { status: "loading" } | { status: "ready" } | { status: "error"; message: string };

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function BookingsScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [records, setRecords] = useState<TripRecord[]>([]);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<TripTab>("active");
  const [now, setNow] = useState(() => new Date());
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "stop"; text: string } | null>(null);

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      setAttempt((value) => value + 1);
    }, []),
  );

  useEffect(() => {
    if (attempt === 0) {
      return;
    }
    const controller = new AbortController();
    setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));
    fetchTrips(controller.signal)
      .then((rows) => {
        if (controller.signal.aborted) {
          return;
        }
        setRecords(rows);
        setLoad({ status: "ready" });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setLoad({ status: "error", message: messageOf(error, TRIPS_LOAD_ERROR) });
      });
    return () => controller.abort();
  }, [attempt]);

  const trips = tripsForTab(
    records.map((trip) => decorateTrip(trip, now)),
    tab,
  );

  const renderTrip = useCallback(
    ({ item }: { item: DecoratedTrip }) => (
      <View className="px-4 pb-4">
        <TripCard
          trip={item}
          confirming={confirmingId === item.id}
          busy={busyId === item.id}
          onAskCancel={() => {
            setNotice(null);
            setConfirmingId(item.id);
          }}
          onDismissCancel={() => setConfirmingId(null)}
          onConfirmCancel={() => {
            setNotice(null);
            setBusyId(item.id);
            cancelTrip(item.id)
              .then(() => {
                setRecords((current) => current.map((trip) => (trip.id === item.id ? { ...trip, status: "cancelled" } : trip)));
                setConfirmingId(null);
                setNotice({ tone: "ok", text: "Rezervasyon iptal edildi." });
                setTab("cancelled");
              })
              .catch((error: unknown) => {
                setNotice({ tone: "stop", text: messageOf(error, CANCEL_FAILED) });
              })
              .finally(() => setBusyId(null));
          }}
          onOpenMechanic={() => router.push(mechanicRoute(item))}
          onOpenContact={() => router.push({ pathname: "/support", params: { carId: item.carId, source: "rental" } })}
          onOpenHandover={() => router.push({ pathname: "/handover", params: { bookingId: item.id } })}
          onOpenAssist={() => router.push({ pathname: "/assist", params: { bookingId: item.id } })}
        />
      </View>
    ),
    [busyId, confirmingId, router],
  );

  let body: ReactNode;
  if (load.status === "loading" && records.length === 0) {
    body = (
      <View className="gap-4 px-4">
        <View className="h-40 rounded-2xl bg-slate-800" />
        <View className="h-40 rounded-2xl bg-slate-800" />
      </View>
    );
  } else if (load.status === "error" && records.length === 0) {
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
        key={tab}
        data={trips}
        keyExtractor={(item) => item.id}
        renderItem={renderTrip}
        extraData={`${confirmingId ?? ""}:${busyId ?? ""}`}
        estimatedItemSize={280}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
        ListEmptyComponent={
          <View className="px-4">
            <Text className="font-body text-base leading-6 text-muted">{emptyTrips(tab)}</Text>
          </View>
        }
      />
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
              router.replace("/");
            }
          }}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Text className="font-heading text-2xl text-ink">Rezervasyonlarım</Text>
      </View>
      <View className="flex-row gap-2 px-4 pb-4">
        {TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                setTab(item.id);
                setConfirmingId(null);
              }}
              className={`flex-1 items-center rounded-2xl border-b-2 px-2 py-3 ${selected ? "border-secondary bg-surface" : "border-transparent"}`}
            >
              <Text className={`font-body-medium text-sm ${selected ? "text-secondary" : "text-muted"}`}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {notice ? (
        <Text className={`px-4 pb-3 font-body text-sm leading-5 ${notice.tone === "ok" ? "text-ink" : "text-urgency-stop"}`}>
          {notice.text}
        </Text>
      ) : null}
      {load.status === "error" && records.length > 0 ? (
        <Text className="px-4 pb-3 font-body text-sm leading-5 text-muted">{load.message}</Text>
      ) : null}
      <View className="min-h-0 flex-1">{body}</View>
    </SafeAreaView>
  );
}
