import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PremiumButton } from "../../components/ui/PremiumButton";

import { formatDailyPrice } from "./labels";

export function RentBar({ dailyPrice, onPress }: { dailyPrice: number; onPress: () => void }) {
  const insets = useSafeAreaInsets();

  return (
    <View className="gap-4 border-t border-slate-800 bg-surface px-4 pt-4" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
      <View className="gap-1">
        <Text className="font-body text-sm text-muted">Günlük ücret</Text>
        <Text className="font-heading text-2xl text-secondary">{formatDailyPrice(dailyPrice)}</Text>
      </View>
      <PremiumButton label="Tarih Seç ve Kirala" onPress={onPress} />
    </View>
  );
}
