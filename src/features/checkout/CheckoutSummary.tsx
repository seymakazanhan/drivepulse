import { useEffect, useState, type ReactNode } from "react";
import { Text, View } from "react-native";
import { Image } from "expo-image";
import { Car } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";
import type { CarDetail } from "../cars/types";

import type { DriverProfile } from "./driver";
import { formatDriverPhone, formatStamp, licenseLabel, licenseTone } from "./present";

function Pulse({ children }: { children: ReactNode }) {
  const opacity = useSharedValue(0.45);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

export function CheckoutSkeleton() {
  return (
    <Pulse>
      <View className="gap-4">
        <GlassCard>
          <View className="gap-2">
            <View className="h-6 w-1/2 rounded-md bg-slate-800" />
            <View className="h-16 rounded-2xl bg-slate-800" />
            <View className="h-4 w-2/3 rounded-md bg-slate-800" />
          </View>
        </GlassCard>
        <GlassCard>
          <View className="h-28 rounded-2xl bg-slate-800" />
        </GlassCard>
        <GlassCard>
          <View className="h-40 rounded-2xl bg-slate-800" />
        </GlassCard>
      </View>
    </Pulse>
  );
}

function Line({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "safe" | "caution" | "stop" }) {
  const valueClass = {
    ink: "text-ink",
    safe: "text-urgency-safe",
    caution: "text-urgency-caution",
    stop: "text-urgency-stop",
  }[tone];

  return (
    <View className="flex-row items-start justify-between gap-4">
      <Text className="font-body text-sm text-muted">{label}</Text>
      <Text className={`flex-1 text-right font-body-medium text-sm ${valueClass}`}>{value}</Text>
    </View>
  );
}

export function CheckoutSummary({
  car,
  pickup,
  dropoff,
  driver,
  email,
}: {
  car: CarDetail;
  pickup: Date;
  dropoff: Date;
  driver: DriverProfile | null;
  email: string | null;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(car.imageUrl) && !failed;
  const license = driver?.licenseStatus ?? "missing";

  return (
    <GlassCard>
      <View className="gap-4">
        <Text className="font-heading text-xl text-ink">Kiralama özeti</Text>
        <View className="flex-row items-center gap-4">
          <View className="h-14 w-20 items-center justify-center overflow-hidden rounded-xl bg-background">
            {showImage ? (
              <Image
                source={{ uri: car.imageUrl ?? undefined }}
                style={{ width: 80, height: 56 }}
                contentFit="cover"
                cachePolicy="memory-disk"
                recyclingKey={car.id}
                onError={() => setFailed(true)}
                accessibilityLabel={`${car.brand} ${car.model}`}
              />
            ) : (
              <Car color={colors.muted} size={22} strokeWidth={1.75} />
            )}
          </View>
          <View className="flex-1 gap-1">
            <Text className="font-heading text-lg text-ink">
              {car.brand} {car.model}
            </Text>
            <Text className="font-body text-sm text-muted">{car.year}</Text>
          </View>
        </View>
        <Line label="Alış" value={formatStamp(pickup)} />
        <Line label="Teslim" value={formatStamp(dropoff)} />
        <View className="h-px bg-slate-800" />
        <Text className="font-heading text-lg text-ink">Sürücü</Text>
        <Line label="Ad soyad" value={driver?.fullName ?? "Ad soyad profilde yok"} />
        <Line label="Telefon" value={formatDriverPhone(driver?.phone ?? null)} />
        <Line label="Ehliyet" value={licenseLabel(license)} tone={licenseTone(license)} />
        <Line label="Hesap" value={email ?? "Hesap e-postası yok"} />
      </View>
    </GlassCard>
  );
}
