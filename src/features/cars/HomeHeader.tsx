import { memo } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { LifeBuoy, MapPin, Shield, Sparkles, UserRound } from "lucide-react-native";

import { colors } from "../../theme/tokens";

import { PICKUP_CITY, greetingLine } from "./greeting";

type HomeHeaderProps = {
  name: string | null;
  hour: number;
  onOpenAccount: () => void;
  onOpenMechanic: () => void;
  onOpenSupport: () => void;
  onOpenAdmin?: () => void;
};

export const HomeHeader = memo(function HomeHeader({
  name,
  hour,
  onOpenAccount,
  onOpenMechanic,
  onOpenSupport,
  onOpenAdmin,
}: HomeHeaderProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <View className="gap-4 px-4 pt-2">
      <View className="flex-row items-center gap-4">
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink" numberOfLines={1}>
            {greetingLine(hour, name)}
          </Text>
          <View className="flex-row items-center gap-2">
            <MapPin color={colors.muted} size={16} strokeWidth={1.75} />
            <Text className="font-body-medium text-sm text-ink">{PICKUP_CITY}</Text>
            <Text className="font-body text-sm text-muted">Alış noktası</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="İletişim ve SSS"
          onPress={onOpenSupport}
          className="h-12 w-12 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <LifeBuoy color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        {onOpenAdmin ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yönetim"
            onPress={onOpenAdmin}
            className="h-12 w-12 items-center justify-center rounded-full border border-slate-800 bg-surface"
          >
            <Shield color={colors.ink} size={20} strokeWidth={1.75} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Hesap"
          onPress={onOpenAccount}
          className="h-12 w-12 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <UserRound color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
      </View>

      <Animated.View style={animatedStyle}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="AI Arıza Tercümanı"
          onPress={onOpenMechanic}
          onPressIn={() => {
            scale.value = withTiming(0.97, { duration: 120 });
          }}
          onPressOut={() => {
            scale.value = withTiming(1, { duration: 160 });
          }}
          className="flex-row items-center justify-center gap-2 rounded-xl bg-accent px-4 py-4 hover:bg-accentHover"
        >
          <Sparkles color={colors.onAccent} size={18} strokeWidth={1.75} />
          <Text className="font-heading text-base text-onAccent">AI Arıza Tercümanı</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
});
