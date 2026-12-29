import { Text, useWindowDimensions, View } from "react-native";
import { Battery, CircleDot, Cog, Fuel, Gauge, Luggage, Users, type LucideIcon } from "lucide-react-native";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { buildSpecItems, type SpecKey } from "./spec";
import type { CarDetail } from "./types";

const icons: Record<SpecKey, LucideIcon> = {
  power: Gauge,
  fuel: Fuel,
  range: Battery,
  transmission: Cog,
  seats: Users,
  trunk: Luggage,
  psi: CircleDot,
};

export function SpecGrid({ car }: { car: CarDetail }) {
  const { width } = useWindowDimensions();
  const itemWidth = Math.floor((width - 32 - 8) / 2);
  const items = buildSpecItems(car);

  return (
    <View className="flex-row flex-wrap gap-2">
      {items.map((item) => {
        const Icon = icons[item.key];
        return (
          <View key={item.key} style={{ width: itemWidth }}>
            <GlassCard>
              <View className="gap-2">
                <Icon color={colors.secondary} size={18} strokeWidth={1.75} />
                <Text className="font-body text-sm text-muted">{item.label}</Text>
                <Text className="font-heading text-lg text-ink">{item.value}</Text>
              </View>
            </GlassCard>
          </View>
        );
      })}
    </View>
  );
}
