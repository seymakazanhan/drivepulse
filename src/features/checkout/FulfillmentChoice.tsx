import { Pressable, Text, View } from "react-native";
import { Check, MapPin, Store } from "lucide-react-native";

import { GlassCard } from "../../components/ui/GlassCard";
import { TextField } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";

import {
  FULFILLMENTS,
  fulfillmentFeeLabel,
  PICKUP_POINT,
  type FulfillmentMode,
} from "./fulfillment";

export function FulfillmentChoice({
  mode,
  address,
  error,
  disabled,
  onMode,
  onAddress,
}: {
  mode: FulfillmentMode;
  address: string;
  error?: string;
  disabled?: boolean;
  onMode: (mode: FulfillmentMode) => void;
  onAddress: (value: string) => void;
}) {
  return (
    <GlassCard>
      <View className="gap-4">
        <View className="gap-1">
          <Text className="font-heading text-xl text-ink">Aracı nasıl alacaksın?</Text>
          <Text className="font-body text-sm leading-5 text-muted">Gel-al ücretsizdir. Adrese teslim ayrı ücretlenir.</Text>
        </View>
        <View className="gap-2">
          {FULFILLMENTS.map((option) => {
            const selected = mode === option.id;
            const Icon = option.id === "delivery" ? MapPin : Store;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="radio"
                accessibilityState={{ selected, disabled }}
                accessibilityLabel={`${option.label}. ${selected ? "Seçili" : "Seçili değil"}. ${fulfillmentFeeLabel(option.id)}`}
                disabled={disabled}
                onPress={() => onMode(option.id)}
                className={`flex-row items-center gap-3 rounded-xl border px-3 py-3 ${selected ? "border-secondary bg-secondary/10" : "border-slate-800"}`}
              >
                <Icon color={selected ? colors.secondary : colors.muted} size={20} strokeWidth={1.75} />
                <View className="flex-1 gap-1">
                  <Text className="font-body-medium text-base text-ink">{option.label}</Text>
                  <Text className="font-body text-sm leading-5 text-muted">{option.detail}</Text>
                </View>
                <View className="items-end gap-2">
                  <Text className="font-body-medium text-sm text-secondary">{fulfillmentFeeLabel(option.id)}</Text>
                  {selected ? <Check color={colors.secondary} size={16} strokeWidth={1.75} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        {mode === "pickup" ? (
          <Text className="font-body text-sm leading-5 text-muted">Alış noktası: {PICKUP_POINT}</Text>
        ) : (
          <TextField
            label="Teslim adresi"
            value={address}
            onChangeText={onAddress}
            error={error}
            placeholder="Mahalle, sokak, bina no"
            autoCapitalize="sentences"
            maxLength={180}
          />
        )}
      </View>
    </GlassCard>
  );
}
