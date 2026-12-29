import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";

export function AdminGoneScreen() {
  const router = useRouter();
  return (
    <SafeAreaView className="flex-1 justify-center bg-background px-4" edges={["top", "bottom"]}>
      <GlassCard>
        <View className="gap-4">
          <Text className="font-body text-base leading-6 text-muted">Bu sayfa bulunamadı. Ana sayfadan devam edebilirsin.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace("/")}
            className="items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="font-body-medium text-base text-ink">Ana sayfaya dön</Text>
          </Pressable>
        </View>
      </GlassCard>
    </SafeAreaView>
  );
}
