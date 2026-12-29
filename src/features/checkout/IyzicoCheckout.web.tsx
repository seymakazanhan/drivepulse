import { Text, View } from "react-native";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { isSafeCheckoutForm } from "./iyzico";

export function IyzicoCheckout({ content }: { content: string }) {
  if (!isSafeCheckoutForm(content)) {
    return (
      <GlassCard>
        <Text className="font-body text-sm leading-5 text-urgency-stop">Ödeme formu şu an gösterilemedi. Yeniden dene.</Text>
      </GlassCard>
    );
  }

  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body{margin:0;background:${colors.surface};color:${colors.ink};font-family:Inter,sans-serif}</style></head><body><div id="iyzipay-checkout-form" class="responsive"></div>${content}</body></html>`;

  return (
    <GlassCard>
      <View className="gap-3">
        <Text className="font-heading text-xl text-ink">iyzico ödeme formu</Text>
        <Text className="font-body text-sm leading-5 text-muted">
          Kart bilgisi iyzico formunda kalır. DrivePulse kart numarasını kaydetmez.
        </Text>
        <iframe
          title="iyzico ödeme formu"
          srcDoc={html}
          sandbox="allow-scripts allow-forms allow-popups"
          style={{ width: "100%", minHeight: 640, borderWidth: 0, backgroundColor: colors.surface }}
        />
      </View>
    </GlassCard>
  );
}
