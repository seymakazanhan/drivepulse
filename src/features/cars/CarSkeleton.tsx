import { useEffect } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";

export function CarSkeleton() {
  const opacity = useSharedValue(0.45);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);

  return (
    <Animated.View style={animatedStyle}>
      <GlassCard flush>
        <View className="h-44 bg-slate-800" />
        <View className="gap-2 p-4">
          <View className="h-4 w-2/3 rounded-md bg-slate-800" />
          <View className="h-3 w-1/3 rounded-full bg-slate-800" />
          <View className="h-3 w-1/2 rounded-md bg-slate-800" />
        </View>
      </GlassCard>
    </Animated.View>
  );
}
