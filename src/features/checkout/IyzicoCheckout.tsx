import { Text, View } from "react-native";

import { GlassCard } from "../../components/ui/GlassCard";

import { isSafeCheckoutForm } from "./iyzico";

export function IyzicoCheckout({ content }: { content: string }) {
  if (!isSafeCheckoutForm(content)) {
    return (
      <GlassCard>
        <Text className="font-body text-sm leading-5 text-urgency-stop">Ödeme formu şu an gösterilemedi. Yeniden dene.</Text>
      </GlassCard>
    );
  }

  return (
    <GlassCard>
      <View className="gap-3">
        <Text className="font-heading text-xl text-ink">iyzico ödeme formu</Text>
        <Text className="font-body text-sm leading-5 text-muted">
          Kart bilgisi iyzico formunda kalır. Bu form web tarayıcıda açılır. Uygulamayı tarayıcıdan açıp ödemeyi tamamla.
        </Text>
      </View>
    </GlassCard>
  );
}
