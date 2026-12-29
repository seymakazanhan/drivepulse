import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import { ChevronDown } from "lucide-react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { FAQ, FAQ_TOPICS, faqByTopic, type FaqItem } from "./faq";

function FaqRow({ item, open, onToggle }: { item: FaqItem; open: boolean; onToggle: (id: string) => void }) {
  const rotation = useSharedValue(open ? 180 : 0);
  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  useEffect(() => {
    rotation.value = withTiming(open ? 180 : 0, { duration: 180 });
  }, [open, rotation]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={() => onToggle(item.id)}
    >
      <GlassCard>
        <View className="gap-3">
          <View className="flex-row items-center gap-3">
            <Text className="flex-1 font-heading-semibold text-base text-ink">{item.question}</Text>
            <Animated.View style={chevronStyle}>
              <ChevronDown color={open ? colors.secondary : colors.muted} size={18} strokeWidth={1.75} />
            </Animated.View>
          </View>
          {open ? (
            <Animated.View entering={FadeIn.duration(180)}>
              <Text className="font-body text-base leading-6 text-muted">{item.answer}</Text>
            </Animated.View>
          ) : null}
        </View>
      </GlassCard>
    </Pressable>
  );
}

export function FaqList({
  openId,
  onToggle,
  items = FAQ,
}: {
  openId: string | null;
  onToggle: (id: string) => void;
  items?: FaqItem[];
}) {
  const topics = FAQ_TOPICS.filter((topic) => items.some((item) => item.topic === topic.id));

  return (
    <View className="gap-6">
      <Text className="font-heading text-xl text-ink">Sık sorulan sorular</Text>
      {topics.map((topic) => (
        <View key={topic.id} className="gap-3">
          <Text className="font-heading text-lg text-ink">{topic.title}</Text>
          {(items === FAQ ? faqByTopic(topic.id) : items.filter((item) => item.topic === topic.id)).map((item) => (
            <FaqRow key={item.id} item={item} open={openId === item.id} onToggle={onToggle} />
          ))}
        </View>
      ))}
    </View>
  );
}
