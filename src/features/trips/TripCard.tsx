import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { Car } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";
import { formatPsi } from "../cars/labels";
import { formatStamp } from "../checkout/present";
import { fulfillmentDetail, fulfillmentLabel } from "../checkout/fulfillment";
import { formatMoney } from "../booking/pricing";

import { canCancel, canOpenMechanic, MECHANIC_SHORTCUT, phaseLabel, type DecoratedTrip } from "./model";

function phaseClass(phase: DecoratedTrip["phase"]): string {
  switch (phase) {
    case "renting":
      return "text-secondary";
    case "upcoming":
      return "text-urgency-caution";
    case "cancelled":
      return "text-urgency-stop";
    default:
      return "text-muted";
  }
}

type TripCardProps = {
  trip: DecoratedTrip;
  confirming: boolean;
  busy: boolean;
  onAskCancel: () => void;
  onConfirmCancel: () => void;
  onDismissCancel: () => void;
  onOpenMechanic: () => void;
  onOpenContact: () => void;
  onOpenHandover: () => void;
  onOpenAssist: () => void;
};

export function TripCard({
  trip,
  confirming,
  busy,
  onAskCancel,
  onConfirmCancel,
  onDismissCancel,
  onOpenMechanic,
  onOpenContact,
  onOpenHandover,
  onOpenAssist,
}: TripCardProps) {
  const [failed, setFailed] = useState(false);
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const showImage = Boolean(trip.imageUrl) && !failed;

  useEffect(() => {
    setFailed(false);
  }, [trip.imageUrl]);

  return (
    <GlassCard>
      <View className="gap-4">
        <View className="flex-row gap-4">
          <View className="h-16 w-24 items-center justify-center overflow-hidden rounded-xl bg-background">
            {showImage ? (
              <Image
                source={{ uri: trip.imageUrl ?? undefined }}
                style={{ width: 96, height: 64 }}
                contentFit="cover"
                cachePolicy="memory-disk"
                recyclingKey={trip.id}
                transition={180}
                accessibilityLabel={`${trip.brand} ${trip.model}`}
                onError={() => setFailed(true)}
              />
            ) : (
              <Car color={colors.muted} size={22} strokeWidth={1.5} />
            )}
          </View>
          <View className="flex-1 gap-1">
            <Text className="font-heading text-lg text-ink">
              {trip.brand} {trip.model}
            </Text>
            <Text className={`font-body-medium text-sm ${phaseClass(trip.phase)}`}>{phaseLabel(trip.phase)}</Text>
            <Text className="font-body text-sm text-muted">{formatPsi(trip.psi)}</Text>
          </View>
        </View>

        <View className="gap-1">
          <Text className="font-body text-sm text-muted">{trip.pnr ? `Kod ${trip.pnr}` : "Kod henüz yok"}</Text>
          <Text className="font-body text-sm leading-5 text-ink">
            {formatStamp(trip.startsAt)} → {formatStamp(trip.endsAt)}
          </Text>
          <Text className="font-heading text-lg text-secondary">{formatMoney(trip.total)}</Text>
          <Text className="font-body-medium text-sm text-ink">{fulfillmentLabel(trip.fulfillment)}</Text>
          <Text className="font-body text-sm leading-5 text-muted">{fulfillmentDetail(trip.fulfillment, trip.deliveryAddress)}</Text>
        </View>

        {canOpenMechanic(trip.phase) ? (
          <Animated.View style={animatedStyle}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={MECHANIC_SHORTCUT}
              onPress={onOpenMechanic}
              onPressIn={() => {
                scale.value = withTiming(0.97, { duration: 120 });
              }}
              onPressOut={() => {
                scale.value = withTiming(1, { duration: 160 });
              }}
              className="flex-row items-center justify-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover"
            >
              <Text className="text-center font-heading-semibold text-base text-onAccent">{MECHANIC_SHORTCUT}</Text>
            </Pressable>
          </Animated.View>
        ) : null}

        {trip.phase !== "cancelled" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Teslim tutanağı"
            onPress={onOpenHandover}
            className="items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="font-body-medium text-base text-ink">Teslim tutanağı</Text>
          </Pressable>
        ) : null}
        {trip.phase === "renting" || trip.phase === "upcoming" ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yol yardım ve acil destek"
            onPress={onOpenAssist}
            className="items-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover"
          >
            <Text className="text-center font-heading-semibold text-base text-onAccent">Yol yardım / Acil destek</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={onOpenContact}
          className="items-center rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Text className="font-body-medium text-base text-ink">İletişim ve SSS</Text>
        </Pressable>

        {canCancel(trip.phase) ? (
          confirming ? (
            <View className="gap-3">
              <Text className="font-body text-sm leading-5 text-muted">
                Bu kiralama henüz başlamadı. İptal edersen bu tarih aralığı yeniden boşalır.
              </Text>
              <View className="flex-row gap-2">
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={onDismissCancel}
                  className="flex-1 items-center rounded-2xl border border-slate-800 px-4 py-4"
                >
                  <Text className="font-body-medium text-base text-ink">Vazgeç</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="İptali onayla"
                  disabled={busy}
                  onPress={onConfirmCancel}
                  className="flex-1 items-center rounded-2xl border border-urgency-stop/40 px-4 py-4"
                >
                  <Text className="font-body-medium text-base text-urgency-stop">{busy ? "İptal ediliyor…" : "İptali onayla"}</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={onAskCancel}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Rezervasyonu iptal et</Text>
            </Pressable>
          )
        ) : null}
      </View>
    </GlassCard>
  );
}
