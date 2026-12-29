import { Pressable, Text, View } from "react-native";
import { Baby, Check, Link2, Shield, ShieldCheck, UserPlus } from "lucide-react-native";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { EXTRAS, extraRateLabel, type ExtraId, type ExtraSelection } from "./extras";

const ICONS = {
  fullCoverage: ShieldCheck,
  extraDriver: UserPlus,
  babySeat: Baby,
  snowChains: Link2,
  miniDamage: Shield,
} as const;

export function ExtraPackages({
  selection,
  disabled,
  onToggle,
}: {
  selection: ExtraSelection;
  disabled?: boolean;
  onToggle: (id: ExtraId) => void;
}) {
  return (
    <GlassCard>
      <View className="gap-4">
        <View className="gap-1">
          <Text className="font-heading text-xl text-ink">Ek paketler</Text>
          <Text className="font-body text-sm leading-5 text-muted">Seçtiklerin toplam tutara hemen eklenir.</Text>
        </View>
        <View className="gap-2">
          {EXTRAS.map((extra) => {
            const selected = selection[extra.id];
            const Icon = ICONS[extra.id];
            return (
              <Pressable
                key={extra.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected, disabled }}
                accessibilityLabel={`${extra.label}. ${selected ? "Seçili" : "Seçili değil"}. ${extraRateLabel(extra)}`}
                disabled={disabled}
                onPress={() => onToggle(extra.id)}
                className={`flex-row items-center gap-3 rounded-xl border px-3 py-3 ${selected ? "border-secondary bg-secondary/10" : "border-slate-800"}`}
              >
                <Icon color={selected ? colors.secondary : colors.muted} size={20} strokeWidth={1.75} />
                <View className="flex-1 gap-1">
                  <Text className="font-body-medium text-base text-ink">{extra.label}</Text>
                  <Text className="font-body text-sm leading-5 text-muted">{extra.detail}</Text>
                </View>
                <View className="items-end gap-2">
                  <Text className="font-body-medium text-sm text-secondary">{extraRateLabel(extra)}</Text>
                  {selected ? <Check color={colors.secondary} size={16} strokeWidth={1.75} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </GlassCard>
  );
}
