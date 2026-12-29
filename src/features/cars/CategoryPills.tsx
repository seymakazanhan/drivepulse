import { Pressable, ScrollView, Text } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Car, Gem, LayoutGrid, Wallet, Zap, type LucideIcon } from "lucide-react-native";

import { colors } from "../../theme/tokens";

import type { CategoryFilter } from "./filter";

const options: { id: CategoryFilter; label: string; Icon: LucideIcon }[] = [
  { id: "all", label: "Tümü", Icon: LayoutGrid },
  { id: "economic", label: "Ekonomik", Icon: Wallet },
  { id: "suv", label: "SUV", Icon: Car },
  { id: "luxury", label: "Lüks", Icon: Gem },
  { id: "electric", label: "Elektrikli", Icon: Zap },
];

function Pill({
  label,
  Icon,
  selected,
  onPress,
}: {
  label: string;
  Icon: LucideIcon;
  selected: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const iconColor = selected ? colors.onSecondary : colors.secondary;

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={onPress}
        onPressIn={() => {
          scale.value = withTiming(0.97, { duration: 120 });
        }}
        onPressOut={() => {
          scale.value = withTiming(1, { duration: 160 });
        }}
        className={`flex-row items-center gap-2 rounded-full border px-4 py-2 ${
          selected ? "border-secondary bg-secondary" : "border-slate-800 bg-surface"
        }`}
      >
        <Icon color={iconColor} size={16} strokeWidth={1.75} />
        <Text className={`font-body-medium text-sm ${selected ? "text-onSecondary" : "text-ink"}`}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function CategoryPills({
  selected,
  onSelect,
}: {
  selected: CategoryFilter;
  onSelect: (category: CategoryFilter) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
    >
      {options.map((option) => (
        <Pill
          key={option.id}
          label={option.label}
          Icon={option.Icon}
          selected={selected === option.id}
          onPress={() => onSelect(option.id)}
        />
      ))}
    </ScrollView>
  );
}
