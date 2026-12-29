import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, CalendarRange } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { RequireAuth } from "../auth/RequireAuth";
import { CAR_DETAIL_MISSING, fetchCarDetail } from "../cars/api";
import { parseCarId } from "../cars/ids";
import { formatDailyPrice } from "../cars/labels";
import type { CarDetail } from "../cars/types";

import { AVAILABILITY_ERROR, fetchBusyWindows } from "./api";
import { formatElapsed, formatMoney, priceQuote, type PriceQuote } from "./pricing";
import { PriceBreakdown } from "./PriceBreakdown";
import { RangeCalendar } from "./RangeCalendar";
import {
  atSlot,
  changeDropoffSlot,
  changePickupSlot,
  DATE_FIRST_REASON,
  DEFAULT_SLOT,
  hasValidPair,
  pairIssue,
  preferredPair,
  pressDay,
  RANGE_BUSY_REASON,
  shiftMonth,
  type BusyWindow,
  type ScheduleNotice,
} from "./schedule";
import { TimeSlots } from "./TimeSlots";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; car: CarDetail; windows: BusyWindow[] }
  | { status: "missing"; message: string }
  | { status: "error"; message: string };

function Pulse({ children }: { children: ReactNode }) {
  const opacity = useSharedValue(0.45);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

function ScheduleSkeleton() {
  return (
    <Pulse>
      <View className="gap-4">
        <GlassCard>
          <View className="gap-2">
            <View className="h-6 w-1/2 rounded-md bg-slate-800" />
            <View className="h-64 rounded-2xl bg-slate-800" />
          </View>
        </GlassCard>
        <GlassCard>
          <View className="h-24 rounded-2xl bg-slate-800" />
        </GlassCard>
      </View>
    </Pulse>
  );
}

function QuoteFooter({
  quote,
  notice,
  hint,
  onContinue,
}: {
  quote: PriceQuote | null;
  notice: ScheduleNotice | null;
  hint: string;
  onContinue: () => void;
}) {
  const insets = useSafeAreaInsets();
  const noticeClass = notice?.tone === "stop" ? "text-urgency-stop" : "text-urgency-caution";

  return (
    <View className="gap-3 border-t border-slate-800 bg-surface px-4 pt-4" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
      {notice ? <Text className={`font-body text-sm leading-5 ${noticeClass}`}>{notice.text}</Text> : null}
      {quote ? (
        <View className="gap-1">
          <Text className="font-body text-sm text-muted">Genel toplam</Text>
          <Text className="font-heading text-2xl text-secondary">{formatMoney(quote.total)}</Text>
          <Text className="font-body text-sm text-muted">
            {formatElapsed(quote.minutes)} · {quote.billableDays === 1 ? "1 gün" : `${quote.billableDays} gün`} faturalanır
          </Text>
        </View>
      ) : notice ? null : (
        <Text className="font-body text-base leading-6 text-muted">{hint}</Text>
      )}
      {quote && !notice ? <PremiumButton label="Ödemeye geç" onPress={onContinue} /> : null}
    </View>
  );
}

export default function BookingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ carId?: string | string[] }>();
  const raw = Array.isArray(params.carId) ? params.carId[0] : params.carId;
  const carId = parseCarId(raw);
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [now, setNow] = useState(() => new Date());
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth());
  const [pickupKey, setPickupKey] = useState<string | null>(null);
  const [dropoffKey, setDropoffKey] = useState<string | null>(null);
  const [pickupTime, setPickupTime] = useState(DEFAULT_SLOT);
  const [dropoffTime, setDropoffTime] = useState(DEFAULT_SLOT);
  const [notice, setNotice] = useState<ScheduleNotice | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setPickupKey(null);
    setDropoffKey(null);
    setPickupTime(DEFAULT_SLOT);
    setDropoffTime(DEFAULT_SLOT);
    setNotice(null);
    const today = new Date();
    setYear(today.getFullYear());
    setMonth(today.getMonth());
  }, [carId]);

  useEffect(() => {
    if (load.status !== "ready" || !pickupKey || !dropoffKey) {
      return;
    }
    if (hasValidPair(pickupKey, dropoffKey, load.windows, now)) {
      return;
    }
    setPickupKey(null);
    setDropoffKey(null);
    setNotice({ tone: "stop", text: RANGE_BUSY_REASON });
  }, [dropoffKey, load, now, pickupKey]);

  useEffect(() => {
    if (!carId) {
      setLoad({ status: "missing", message: "Tarih seçmek için önce bir araç aç." });
      return;
    }

    const controller = new AbortController();
    setLoad({ status: "loading" });
    Promise.all([fetchCarDetail(carId, controller.signal), fetchBusyWindows(carId, controller.signal)])
      .then(([car, windows]) => {
        if (controller.signal.aborted) {
          return;
        }
        if (!car) {
          setLoad({ status: "missing", message: CAR_DETAIL_MISSING });
          return;
        }
        setLoad({ status: "ready", car, windows });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
          return;
        }
        const message =
          error instanceof SupabaseConfigError
            ? error.message
            : error instanceof Error
              ? error.message
              : AVAILABILITY_ERROR;
        setLoad({ status: "error", message });
      });

    return () => controller.abort();
  }, [attempt, carId]);

  const windows = load.status === "ready" ? load.windows : [];
  const selectionIssue = pickupKey && dropoffKey ? pairIssue(pickupKey, pickupTime, dropoffKey, dropoffTime, windows, now) : null;
  const pickupDate = pickupKey ? atSlot(pickupKey, pickupTime) : null;
  const dropoffDate = dropoffKey ? atSlot(dropoffKey, dropoffTime) : null;
  const quote =
    load.status === "ready" && !selectionIssue && pickupDate && dropoffDate
      ? priceQuote(load.car.dailyPrice, pickupDate, dropoffDate)
      : null;
  const banner = notice ?? selectionIssue;

  function onDay(key: string) {
    const next = pressDay(pickupKey, dropoffKey, key, windows, now);
    setPickupKey(next.pickupKey);
    setDropoffKey(next.dropoffKey);
    setNotice(next.notice);
    if (next.pickupKey && next.dropoffKey && !next.notice) {
      const pair = preferredPair(next.pickupKey, next.dropoffKey, windows, now);
      if (pair) {
        setPickupTime(pair.pickup);
        setDropoffTime(pair.dropoff);
      }
    }
  }

  function onMonth(delta: number) {
    const next = shiftMonth(year, month, delta, now);
    setYear(next.year);
    setMonth(next.month);
    if (next.notice) {
      setNotice(next.notice);
    }
  }

  function onPickup(slot: string) {
    if (!pickupKey || !dropoffKey) {
      setNotice({ tone: "caution", text: DATE_FIRST_REASON });
      return;
    }
    const next = changePickupSlot(pickupKey, slot, dropoffKey, dropoffTime, windows, now);
    setPickupTime(next.pickup);
    setDropoffTime(next.dropoff);
    setNotice(next.notice);
  }

  function onDropoff(slot: string) {
    if (!pickupKey || !dropoffKey) {
      setNotice({ tone: "caution", text: DATE_FIRST_REASON });
      return;
    }
    const next = changeDropoffSlot(pickupKey, pickupTime, dropoffKey, slot, dropoffTime, windows, now);
    setDropoffTime(next.dropoff);
    setNotice(next.notice);
  }

  let body: ReactNode;
  if (!carId || load.status === "missing" || load.status === "error") {
    const message =
      load.status === "missing" || load.status === "error" ? load.message : "Tarih seçmek için önce bir araç aç.";
    body = (
      <GlassCard>
        <View className="gap-4">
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
      </GlassCard>
    );
  } else if (load.status === "loading") {
    body = <ScheduleSkeleton />;
  } else {
    body = (
      <View className="gap-4">
        <RangeCalendar
          year={year}
          month={month}
          now={now}
          windows={windows}
          pickupKey={pickupKey}
          dropoffKey={dropoffKey}
          onDay={onDay}
          onMonth={onMonth}
        />
        <TimeSlots
          pickupKey={pickupKey}
          dropoffKey={dropoffKey}
          pickupTime={pickupTime}
          dropoffTime={dropoffTime}
          windows={windows}
          now={now}
          onPickup={onPickup}
          onDropoff={onDropoff}
          onReject={setNotice}
        />
        <PriceBreakdown quote={quote} />
      </View>
    );
  }

  const car = load.status === "ready" ? load.car : null;
  const hint = pickupKey ? "Teslim tarihini seç." : "Alış ve teslim tarihini seç.";

  function continueToPay() {
    if (!car || !pickupDate || !dropoffDate || !quote || banner) {
      return;
    }
    router.push({
      pathname: "/checkout",
      params: {
        carId: car.id,
        pickup: pickupDate.toISOString(),
        dropoff: dropoffDate.toISOString(),
      },
    });
  }

  return (
    <RequireAuth>
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <View className="flex-row items-center gap-2 px-4 py-2">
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
            className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
          >
            <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
          </Pressable>
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
              <CalendarRange color={colors.muted} size={18} strokeWidth={1.75} />
              <Text className="font-heading text-2xl text-ink">Tarih ve ücret</Text>
            </View>
            <Text className="font-body text-sm text-muted">
              {car ? `${car.brand} ${car.model} · ${formatDailyPrice(car.dailyPrice)}` : "Alış ve teslim"}
            </Text>
          </View>
        </View>
        <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
          <View className="gap-4 px-4 py-4">{body}</View>
        </ScrollView>
        {load.status === "ready" ? (
          <QuoteFooter quote={quote} notice={banner} hint={hint} onContinue={continueToPay} />
        ) : (
          <View style={{ height: insets.bottom }} />
        )}
      </SafeAreaView>
    </RequireAuth>
  );
}
