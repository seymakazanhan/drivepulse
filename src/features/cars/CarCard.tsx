import { memo, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { Car } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { formatDailyPrice, formatPsi, labelCategory, labelFuel, labelTransmission } from "./labels";
import type { CarSummary } from "./types";

export const CarCard = memo(function CarCard({ car, onOpen }: { car: CarSummary; onOpen?: (id: string) => void }) {
  const [failed, setFailed] = useState(false);
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  useEffect(() => {
    setFailed(false);
  }, [car.imageUrl]);

  const showImage = Boolean(car.imageUrl) && !failed;

  const card = (
    <GlassCard flush>
      <View className="h-44 items-center justify-center bg-background">
        {showImage ? (
          <Image
            source={{ uri: car.imageUrl ?? undefined }}
            style={{ width: "100%", height: 176 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={car.id}
            transition={180}
            accessibilityLabel={onOpen ? undefined : `${car.brand} ${car.model}`}
            onError={() => setFailed(true)}
          />
        ) : (
          <Car color={colors.muted} size={36} strokeWidth={1.5} />
        )}
      </View>
      <View className="gap-2 p-4">
        <View className="flex-row items-start justify-between gap-2">
          <Text className="flex-1 font-heading text-xl text-ink">
            {car.brand} {car.model}
          </Text>
          <Text className="font-body text-sm text-muted">{car.year}</Text>
        </View>
        <View className="self-start rounded-full border border-secondary/60 px-3 py-1">
          <Text className="font-body-medium text-xs text-secondary">{labelCategory(car.category)}</Text>
        </View>
        <Text className="font-heading text-base text-secondary">{formatDailyPrice(car.dailyPrice)}</Text>
        <Text className="font-body text-sm text-muted">
          {labelTransmission(car.transmission)} · {labelFuel(car.fuelType)} · {formatPsi(car.tirePressurePsi)}
        </Text>
      </View>
    </GlassCard>
  );

  if (!onOpen) {
    return card;
  }

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${car.brand} ${car.model}`}
        onPress={() => onOpen(car.id)}
        onPressIn={() => {
          scale.value = withTiming(0.98, { duration: 120 });
        }}
        onPressOut={() => {
          scale.value = withTiming(1, { duration: 160 });
        }}
      >
        {card}
      </Pressable>
    </Animated.View>
  );
});
