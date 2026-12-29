import { Text, View } from "react-native";

import { GlassCard } from "../../components/ui/GlassCard";

import {
  formatBillableDays,
  formatElapsed,
  formatMoney,
  INSURANCE_PERCENT,
  PRICE_RULE,
  WEEKLY_DISCOUNT_MIN_DAYS,
  WEEKLY_DISCOUNT_PERCENT,
  type PriceQuote,
} from "./pricing";

function Line({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "muted" | "amber" | "accent" | "secondary" }) {
  const valueClass = {
    ink: "text-ink",
    muted: "text-muted",
    amber: "text-accent",
    accent: "text-accent",
    secondary: "text-secondary",
  }[tone];

  return (
    <View className="flex-row items-start justify-between gap-4">
      <Text className="flex-1 font-body text-sm text-muted">{label}</Text>
      <Text className={`font-body-medium text-sm ${valueClass}`}>{value}</Text>
    </View>
  );
}

export function PriceBreakdown({ quote }: { quote: PriceQuote | null }) {
  return (
    <GlassCard>
      <View className="gap-4">
        <Text className="font-heading text-xl text-ink">Ücret</Text>
        {quote ? (
          <View className="gap-2">
            <Line label="Günlük ücret" value={formatMoney(quote.dailyPrice)} tone="secondary" />
            <Line label="Süre" value={formatElapsed(quote.minutes)} />
            <Line label="Faturalanan" value={formatBillableDays(quote.billableDays)} />
            <Line label={`Araç bedeli (${formatBillableDays(quote.billableDays)})`} value={formatMoney(quote.rental)} />
            <Line label={`Sigorta (%${INSURANCE_PERCENT})`} value={formatMoney(quote.insurance)} />
            <Line
              label={`Haftalık indirim (%${WEEKLY_DISCOUNT_PERCENT})`}
              value={quote.discount > 0 ? `−${formatMoney(quote.discount)}` : formatMoney(0)}
              tone={quote.discount > 0 ? "amber" : "muted"}
            />
            {quote.discount === 0 ? (
              <Text className="font-body text-xs leading-5 text-muted">
                {WEEKLY_DISCOUNT_MIN_DAYS} gün ve üzerinde %{WEEKLY_DISCOUNT_PERCENT} uygulanır.
              </Text>
            ) : null}
            <View className="my-2 h-px bg-slate-800" />
            <Line label="Genel toplam" value={formatMoney(quote.total)} tone="secondary" />
          </View>
        ) : (
          <Text className="font-body text-sm leading-5 text-muted">
            Tutar, geçerli bir alış ve teslim aralığı seçilince hesaplanır.
          </Text>
        )}
        <Text className="font-body text-sm leading-5 text-muted">{PRICE_RULE}</Text>
      </View>
    </GlassCard>
  );
}
