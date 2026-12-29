import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { colors } from "../../theme/tokens";
import { RequireAuth } from "../auth/RequireAuth";

export default function PaymentFailedScreen() {
  const router = useRouter();

  return (
    <RequireAuth>
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <View className="flex-row items-center gap-2 px-4 py-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Geri"
            onPress={() => router.replace("/bookings")}
            className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
          >
            <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
          </Pressable>
          <Text className="font-heading text-2xl text-ink">Ödeme tamamlanamadı</Text>
        </View>
        <View className="flex-1 justify-center px-4">
          <GlassCard>
            <View className="gap-4">
              <Text className="font-body text-base leading-6 text-muted">
                Ödeme alınamadı veya tutar rezervasyonla eşleşmedi. Kartından çekim olmadıysa tarih seçip yeniden dene.
              </Text>
              <PremiumButton label="Rezervasyonlarıma dön" onPress={() => router.replace("/bookings")} />
            </View>
          </GlassCard>
        </View>
      </SafeAreaView>
    </RequireAuth>
  );
}
