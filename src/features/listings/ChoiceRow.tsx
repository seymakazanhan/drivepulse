import { Pressable, Text, View } from "react-native";

type Choice<T extends string> = { id: T; label: string };

export function ChoiceRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Choice<T>[];
  onChange: (value: T) => void;
}) {
  return (
    <View className="gap-2">
      <Text className="font-body-medium text-sm text-ink">{label}</Text>
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.id === value;
          return (
            <Pressable
              key={option.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.id)}
              className={`rounded-full border px-4 py-2 ${selected ? "border-secondary bg-secondary" : "border-slate-800 bg-surface"}`}
            >
              <Text className={`font-body-medium text-sm ${selected ? "text-onSecondary" : "text-ink"}`}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
