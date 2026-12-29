import { Text, View } from "react-native";

export type UrgencyLevel = "safe" | "caution" | "stop";

const labelByLevel: Record<UrgencyLevel, string> = {
  safe: "Güvenli",
  caution: "Dikkat",
  stop: "Hemen dur",
};

const toneByLevel: Record<UrgencyLevel, string> = {
  safe: "border-urgency-safe/40 bg-urgency-safe/15",
  caution: "border-urgency-caution/40 bg-urgency-caution/15",
  stop: "border-urgency-stop/40 bg-urgency-stop/15",
};

const dotByLevel: Record<UrgencyLevel, string> = {
  safe: "bg-urgency-safe",
  caution: "bg-urgency-caution",
  stop: "bg-urgency-stop",
};

const textByLevel: Record<UrgencyLevel, string> = {
  safe: "text-urgency-safe",
  caution: "text-urgency-caution",
  stop: "text-urgency-stop",
};

type UrgencyBadgeProps = {
  level: UrgencyLevel;
};

export function UrgencyBadge({ level }: UrgencyBadgeProps) {
  const label = labelByLevel[level];

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`${label} aciliyet`}
      className={`flex-row items-center gap-2 rounded-full border px-4 py-2 ${toneByLevel[level]}`}
    >
      <View className={`h-2 w-2 rounded-full ${dotByLevel[level]}`} />
      <Text className={`font-body-medium text-sm ${textByLevel[level]}`}>{label}</Text>
    </View>
  );
}
