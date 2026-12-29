import { useEffect, type ReactNode } from "react";
import { View } from "react-native";
import { useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { loginParams } from "./redirect";
import { useAuthStore } from "./store";
import { useNavigatorReady } from "./useNavigatorReady";

function GuardSkeleton() {
  const opacity = useSharedValue(0.45);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);

  return (
    <View className="flex-1 justify-center bg-background px-4">
      <Animated.View style={animatedStyle} className="gap-2">
        <View className="h-4 w-2/3 rounded-md bg-slate-800" />
        <View className="h-4 w-1/2 rounded-md bg-slate-800" />
        <View className="h-12 w-full rounded-2xl bg-slate-800" />
      </Animated.View>
    </View>
  );
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const initialized = useAuthStore((state) => state.initialized);
  const session = useAuthStore((state) => state.session);
  const pathname = usePathname();
  const params = useGlobalSearchParams<{
    carId?: string | string[];
    pickup?: string | string[];
    dropoff?: string | string[];
    pnr?: string | string[];
  }>();
  const router = useRouter();
  const navigatorReady = useNavigatorReady();

  useEffect(() => {
    if (navigatorReady && initialized && !session) {
      router.replace({ pathname: "/login", params: loginParams(pathname, params) });
    }
  }, [initialized, navigatorReady, params, pathname, router, session]);

  if (!initialized || !session) {
    return <GuardSkeleton />;
  }

  return children;
}
