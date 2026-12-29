import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BlurView } from "expo-blur";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { cardBrand, digitsOnly, expectedCvvLength, previewExpiry, previewHolder, previewPan } from "./card";

export function CardPreview({
  number,
  holder,
  expiry,
  cvv,
  flipped,
}: {
  number: string;
  holder: string;
  expiry: string;
  cvv: string;
  flipped: boolean;
}) {
  const spin = useSharedValue(0);

  useEffect(() => {
    spin.value = withTiming(flipped ? 1 : 0, { duration: 520 });
  }, [flipped, spin]);

  const frontStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${12 + spin.value * 168}deg` }],
    backfaceVisibility: "hidden",
    zIndex: spin.value < 0.5 ? 1 : 0,
  }));
  const backStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 1200 }, { rotateY: `${192 + spin.value * 168}deg` }],
    backfaceVisibility: "hidden",
    zIndex: spin.value >= 0.5 ? 1 : 0,
  }));

  const digits = digitsOnly(number);
  const brand = cardBrand(digits);
  const cvvLength = expectedCvvLength(digits);
  const cvvShown = (cvv || "").padEnd(cvvLength, "•").slice(0, cvvLength);

  return (
    <View className="h-52" accessibilityLabel="Sanal kart önizlemesi" pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFillObject, frontStyle]}>
        <View className="flex-1 overflow-hidden rounded-2xl border border-slate-800 bg-surface">
          <BlurView intensity={32} tint="dark" style={StyleSheet.absoluteFillObject} />
          <View className="flex-1 justify-between p-4">
            <View className="flex-row items-center justify-between">
              <View className="gap-2">
                <Text className="font-body-medium text-sm text-muted">DrivePulse</Text>
                <View className="h-7 w-10 rounded-md bg-secondary" />
              </View>
              <Text className="font-heading text-lg text-ink">{brand}</Text>
            </View>
            <Text className="font-heading text-xl tracking-wide text-ink" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {previewPan(number)}
            </Text>
            <View className="flex-row items-end justify-between gap-4">
              <View className="flex-1 gap-1">
                <Text className="font-body text-xs text-muted">Kart sahibi</Text>
                <Text className="font-body-medium text-sm text-ink" numberOfLines={1}>
                  {previewHolder(holder)}
                </Text>
              </View>
              <View className="items-end gap-1">
                <Text className="font-body text-xs text-muted">Son kullanma</Text>
                <Text className="font-body-medium text-sm text-ink">{previewExpiry(expiry)}</Text>
              </View>
            </View>
          </View>
        </View>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFillObject, backStyle]}>
        <View className="flex-1 overflow-hidden rounded-2xl border border-slate-800 bg-surface">
          <BlurView intensity={32} tint="dark" style={StyleSheet.absoluteFillObject} />
          <View className="mt-6 h-10 bg-secondary" />
          <View className="flex-row items-center justify-end px-4 pt-4">
            <View className="min-w-24 items-end rounded-md bg-background px-4 py-2">
              <Text className="font-body text-xs text-muted">CVV</Text>
              <Text className="font-heading text-lg text-ink">{cvvShown}</Text>
            </View>
          </View>
          <Text className="px-4 pt-4 font-body text-xs text-muted">Simülasyon kartı. Bilgiler kaydedilmez.</Text>
        </View>
      </Animated.View>
    </View>
  );
}
