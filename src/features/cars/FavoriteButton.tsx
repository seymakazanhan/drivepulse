import { Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Heart } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { colors } from "../../theme/tokens";
import { useAuthStore } from "../auth/store";
import { useFavoritesStore } from "../favorites/store";

export function FavoriteButton({ carId }: { carId: string }) {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const active = useFavoritesStore((state) => state.ids.includes(carId));
  const toggle = useFavoritesStore((state) => state.toggle);
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  function onPress() {
    if (!user) {
      router.push({ pathname: "/login", params: { redirect: `/car/${carId}` } });
      return;
    }
    void toggle(carId);
  }

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={active ? "Favorilerden çıkar" : "Favorilere ekle"}
        accessibilityState={{ selected: active }}
        onPress={onPress}
        onPressIn={() => {
          scale.value = withTiming(0.9, { duration: 120 });
        }}
        onPressOut={() => {
          scale.value = withTiming(1, { duration: 160 });
        }}
        className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-background/80"
      >
        <Heart color={active ? colors.secondary : colors.ink} fill={active ? colors.secondary : "transparent"} size={20} strokeWidth={1.75} />
      </Pressable>
    </Animated.View>
  );
}
