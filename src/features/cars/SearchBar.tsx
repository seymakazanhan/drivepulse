import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Search, SlidersHorizontal } from "lucide-react-native";

import { colors } from "../../theme/tokens";

type SearchBarProps = {
  value: string;
  filtersActive: boolean;
  onChangeText: (value: string) => void;
  onOpenFilters: () => void;
};

export function SearchBar({ value, filtersActive, onChangeText, onOpenFilters }: SearchBarProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View className="flex-row items-center gap-2 px-4">
      <View className={`h-14 flex-1 flex-row items-center rounded-2xl border bg-input px-4 focus-within:border-secondary ${focused ? "border-secondary" : "border-inputBorder"}`}>
        <Search color={colors.muted} size={18} strokeWidth={1.75} />
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="Marka veya model ara"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Marka veya model ara"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="flex-1 px-3 font-body text-base text-ink"
          style={{ color: colors.ink }}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Filtreler"
        onPress={onOpenFilters}
        className={`h-14 w-14 items-center justify-center rounded-2xl border bg-surface ${filtersActive ? "border-secondary" : "border-slate-800"}`}
      >
        <SlidersHorizontal color={filtersActive ? colors.secondary : colors.ink} size={18} strokeWidth={1.75} />
        {filtersActive ? <View className="absolute right-3 top-3 h-2 w-2 rounded-full bg-secondary" /> : null}
      </Pressable>
    </View>
  );
}
