import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { colors } from "../../theme/tokens";

type PremiumButtonProps = {
  label: string;
  onPress?: () => void;
  busy?: boolean;
  disabled?: boolean;
};

export function PremiumButton({ label, onPress, busy = false, disabled = false }: PremiumButtonProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const inactive = busy || disabled;

  return (
    <Animated.View style={animatedStyle} className={inactive ? "opacity-60" : undefined}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: inactive, busy }}
        disabled={inactive}
        onPress={onPress}
        onPressIn={() => {
          if (!inactive) {
            scale.value = withTiming(0.97, { duration: 120 });
          }
        }}
        onPressOut={() => {
          scale.value = withTiming(1, { duration: 160 });
        }}
        className="primary-cta w-full items-center rounded-xl bg-accent px-4 py-4 hover:bg-accentHover"
      >
        <View className="flex-row items-center gap-2">
          {busy ? <ActivityIndicator color={colors.onAccent} /> : null}
          <Text className="font-heading text-base text-onAccent">{label}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}
