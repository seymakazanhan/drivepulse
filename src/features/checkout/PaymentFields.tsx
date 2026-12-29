import { Text, View } from "react-native";

import { GlassCard } from "../../components/ui/GlassCard";
import { TextField } from "../../components/ui/TextField";
import { formatMoney } from "../booking/pricing";

import { applyCoupon, type CheckoutCharge } from "./extras";

export function ChargeBreakdown({ charge, discount = 0, discountLabel = "Kupon" }: { charge: CheckoutCharge; discount?: number; discountLabel?: string }) {
  const payable = applyCoupon(charge, discount);
  return (
    <GlassCard>
      <View className="gap-3">
        <Text className="font-heading text-xl text-ink">Tutar</Text>
        <View className="flex-row items-start justify-between gap-4">
          <Text className="font-body text-sm text-muted">Kiralama tutarı</Text>
          <Text className="font-body-medium text-sm text-ink">{formatMoney(charge.rental)}</Text>
        </View>
        {charge.lines.length === 0 ? (
          <Text className="font-body text-sm text-muted">Ek paket seçilmedi.</Text>
        ) : (
          charge.lines.map((line) => (
            <View key={line.id} className="flex-row items-start justify-between gap-4">
              <Text className="flex-1 font-body text-sm text-muted">{line.label}</Text>
              <Text className="font-body-medium text-sm text-ink">{formatMoney(line.amount)}</Text>
            </View>
          ))
        )}
        {discount > 0 ? (
          <View className="flex-row items-start justify-between gap-4">
            <Text className="flex-1 font-body text-sm text-muted">{discountLabel}</Text>
            <Text className="font-body-medium text-sm text-accent">-{formatMoney(discount)}</Text>
          </View>
        ) : null}
        {charge.delivery > 0 ? (
          <View className="flex-row items-start justify-between gap-4">
            <Text className="flex-1 font-body text-sm text-muted">Adrese teslim</Text>
            <Text className="font-body-medium text-sm text-ink">{formatMoney(charge.delivery)}</Text>
          </View>
        ) : null}
        <View className="h-px bg-slate-800" />
        <View className="flex-row items-start justify-between gap-4">
          <Text className="font-body text-sm text-muted">Genel toplam</Text>
          <Text className="font-heading text-lg text-secondary">{formatMoney(payable.total)}</Text>
        </View>
      </View>
    </GlassCard>
  );
}

export function PaymentFields({
  number,
  holder,
  expiry,
  cvv,
  errors,
  onNumber,
  onHolder,
  onExpiry,
  onCvv,
  onCvvFocus,
  onCvvBlur,
}: {
  number: string;
  holder: string;
  expiry: string;
  cvv: string;
  errors: Record<string, string>;
  onNumber: (value: string) => void;
  onHolder: (value: string) => void;
  onExpiry: (value: string) => void;
  onCvv: (value: string) => void;
  onCvvFocus: () => void;
  onCvvBlur: () => void;
}) {
  return (
    <GlassCard>
      <View className="gap-4">
        <View className="gap-1">
          <Text className="font-heading text-xl text-ink">Ödeme</Text>
          <Text className="font-body text-sm leading-5 text-muted">
            Bu adım simülasyondur. Kart numarası, son kullanma tarihi ve CVV veritabanına yazılmaz.
          </Text>
        </View>
        <TextField
          label="Kart numarası"
          value={number}
          onChangeText={onNumber}
          error={errors.number}
          placeholder="•••• •••• •••• ••••"
          keyboardType="number-pad"
          maxLength={23}
        />
        <TextField
          label="Kart üzerindeki ad"
          value={holder}
          onChangeText={onHolder}
          error={errors.holder}
          placeholder="Ad Soyad"
          autoCapitalize="words"
          textContentType="name"
          maxLength={40}
        />
        <View className="flex-row gap-4">
          <View className="flex-1">
            <TextField
              label="Son kullanma"
              value={expiry}
              onChangeText={onExpiry}
              error={errors.expiry}
              placeholder="AA/YY"
              keyboardType="number-pad"
              maxLength={5}
            />
          </View>
          <View className="flex-1">
            <TextField
              label="CVV"
              value={cvv}
              onChangeText={onCvv}
              error={errors.cvv}
              placeholder="123"
              keyboardType="number-pad"
              maxLength={4}
              onFocus={onCvvFocus}
              onBlur={onCvvBlur}
            />
          </View>
        </View>
        <Text className="font-body text-sm leading-5 text-muted">Güvenlik koduna dokununca kart arkaya döner.</Text>
      </View>
    </GlassCard>
  );
}
