import { useEffect } from "react";
import { Text, View } from "react-native";
import { Image } from "expo-image";
import { Info, Shield, Wrench } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";
import { UrgencyBadge } from "../../components/ui/UrgencyBadge";
import { colors } from "../../theme/tokens";
import { serviceLabel, urgencyLevel } from "../diagnostics/history";

import { resultCards, type VisionReport } from "./report";

const icons = {
  urgency: Shield,
  meaning: Info,
  action: Wrench,
} as const;

type ResultCardsProps = {
  report: VisionReport;
  previewUri: string | null;
};

function ResultCardView({
  index,
  id,
  title,
  body,
  report,
}: {
  index: number;
  id: "urgency" | "meaning" | "action";
  title: string;
  body: string;
  report: VisionReport;
}) {
  const opacity = useSharedValue(0);
  const offset = useSharedValue(12);
  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: offset.value }],
  }));

  useEffect(() => {
    opacity.value = withDelay(index * 90, withTiming(1, { duration: 280 }));
    offset.value = withDelay(index * 90, withTiming(0, { duration: 280 }));
  }, [index, offset, opacity]);

  const Icon = icons[id];
  const level = urgencyLevel(report.urgency);
  const bar = level === "safe" ? "bg-urgency-safe" : level === "caution" ? "bg-urgency-caution" : "bg-urgency-stop";
  const iconColor = id === "urgency" ? colors.urgency[level] : colors.muted;

  return (
    <Animated.View style={animatedStyle}>
      <GlassCard>
        <View className="gap-3">
          {id === "urgency" ? <View className={`h-1 w-16 rounded-full ${bar}`} /> : null}
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-2">
              <Icon color={iconColor} size={18} strokeWidth={1.75} />
              <Text className="font-heading-semibold text-base text-ink">{title}</Text>
            </View>
            {id === "urgency" ? <UrgencyBadge level={level} /> : null}
          </View>
          <Text className="font-body text-base leading-6 text-ink">{body}</Text>
          {id === "action" ? (
            <Text className="font-body-medium text-sm text-ink">Önerilen yer: {serviceLabel(report.serviceType)}</Text>
          ) : null}
        </View>
      </GlassCard>
    </Animated.View>
  );
}

export function ResultCards({ report, previewUri }: ResultCardsProps) {
  const cards = resultCards(report);

  return (
    <View className="gap-4">
      {previewUri ? (
        <View className="overflow-hidden rounded-2xl border border-slate-800">
          <Image
            source={{ uri: previewUri }}
            cachePolicy="memory-disk"
            contentFit="cover"
            accessibilityLabel="Okunan gösterge fotoğrafı"
            style={{ width: "100%", height: 160 }}
          />
        </View>
      ) : null}
      <View className="gap-1">
        <Text className="font-heading text-2xl text-ink">{report.lightName}</Text>
        <Text className="font-body text-sm text-muted">Üç kartta, sade Türkçe</Text>
      </View>
      {cards.map((card, index) => (
        <ResultCardView key={card.id} index={index} id={card.id} title={card.title} body={card.body} report={report} />
      ))}
    </View>
  );
}
