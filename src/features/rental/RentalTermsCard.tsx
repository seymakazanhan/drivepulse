import { Text, View } from "react-native";

import { GlassCard } from "../../components/ui/GlassCard";
import { formatMoney } from "../booking/pricing";

import { CANCELLATION_TERM, DEPOSIT_NOTE, KM_TERM, depositFor } from "./terms";

export function RentalTermsCard({ dailyPrice, category }: { dailyPrice: number; category: string }) {
  const deposit = depositFor(category);
  return (
    <GlassCard>
      <View className="gap-3">
        <Text className="font-heading text-xl text-ink">Kiralama koşulları</Text>
        <View className="flex-row items-start justify-between gap-4">
          <Text className="font-body text-sm text-muted">Günlük ücret</Text>
          <Text className="font-heading text-sm text-secondary">{formatMoney(dailyPrice)}</Text>
        </View>
        <View className="flex-row items-start justify-between gap-4">
          <Text className="font-body text-sm text-muted">Depozito / provizyon</Text>
          <Text className="font-body-medium text-sm text-secondary">{formatMoney(deposit)}</Text>
        </View>
        <Text className="font-body text-sm leading-5 text-muted">{DEPOSIT_NOTE}</Text>
        <Text className="font-body text-sm leading-5 text-ink">{KM_TERM}</Text>
        <Text className="font-body text-sm leading-5 text-ink">
          Ek güvence: tam kasko günde 220 TL, mini hasar sigortası günde 90 TL. İkisi de isteğe bağlıdır.
        </Text>
        <Text className="font-body text-sm leading-5 text-ink">{CANCELLATION_TERM}</Text>
      </View>
    </GlassCard>
  );
}
