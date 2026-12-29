import { Text, View } from "react-native";

import { kpsLabel, kpsTone } from "./present";
import type { KpsStatus } from "./service";

const boxByTone: Record<"safe" | "caution" | "stop", string> = {
  safe: "border-urgency-safe/40 bg-urgency-safe/15",
  caution: "border-urgency-caution/40 bg-urgency-caution/15",
  stop: "border-urgency-stop/40 bg-urgency-stop/15",
};

const textByTone: Record<"safe" | "caution" | "stop", string> = {
  safe: "text-urgency-safe",
  caution: "text-urgency-caution",
  stop: "text-urgency-stop",
};

export function KpsBadge({ status }: { status: KpsStatus | null | undefined }) {
  const tone = kpsTone(status);
  const label = kpsLabel(status);
  return (
    <View accessibilityRole="text" accessibilityLabel={`KPS ${label}`} className={`self-start rounded-full border px-3 py-1 ${boxByTone[tone]}`}>
      <Text className={`font-body-medium text-sm ${textByTone[tone]}`}>{label}</Text>
    </View>
  );
}
