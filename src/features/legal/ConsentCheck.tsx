import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Check } from "lucide-react-native";

import { colors } from "../../theme/tokens";

export function ConsentCheck({
  checked,
  disabled,
  error,
  onToggle,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  error?: string;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked, disabled }}
        disabled={disabled}
        onPress={onToggle}
        className={`flex-row items-start gap-3 rounded-xl border px-3 py-3 ${checked ? "border-secondary bg-secondary/10" : "border-slate-800"}`}
      >
        <View className={`mt-0.5 h-5 w-5 items-center justify-center rounded-md border ${checked ? "border-secondary bg-secondary" : "border-slate-700 bg-background"}`}>
          {checked ? <Check color={colors.onSecondary} size={14} strokeWidth={2.25} /> : null}
        </View>
        <View className="flex-1">{children}</View>
      </Pressable>
      {error ? <Text className="font-body text-sm leading-5 text-urgency-stop">{error}</Text> : null}
    </View>
  );
}

export function LegalTextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} className="self-start py-1">
      <Text className="font-body-medium text-sm text-ink">{label}</Text>
    </Pressable>
  );
}
