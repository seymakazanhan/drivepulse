import { useEffect, useRef } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Clock } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import {
  dropoffSlotState,
  pickupSlotState,
  TIME_SLOTS,
  type BusyWindow,
  type ScheduleNotice,
  type SlotState,
} from "./schedule";

type TimeSlotsProps = {
  pickupKey: string | null;
  dropoffKey: string | null;
  pickupTime: string;
  dropoffTime: string;
  windows: readonly BusyWindow[];
  now: Date;
  onPickup: (slot: string) => void;
  onDropoff: (slot: string) => void;
  onReject: (notice: ScheduleNotice) => void;
};

function SlotChip({ state, label, onPress }: { state: SlotState; label: string; onPress: () => void }) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const selected = state.selected && state.enabled;

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected, disabled: !state.enabled }}
        onPress={onPress}
        onPressIn={() => {
          scale.value = withTiming(0.94, { duration: 120 });
        }}
        onPressOut={() => {
          scale.value = withTiming(1, { duration: 160 });
        }}
        className={`h-11 w-[72px] items-center justify-center rounded-full border ${
          selected ? "border-secondary bg-secondary" : "border-slate-800"
        } ${state.enabled ? "" : "opacity-40"}`}
      >
        <Text className={`font-body-medium text-sm ${selected ? "text-onSecondary" : "text-ink"}`}>{state.slot}</Text>
      </Pressable>
    </Animated.View>
  );
}

function SlotRow({
  title,
  states,
  noun,
  selected,
  onSelect,
  onReject,
}: {
  title: string;
  states: SlotState[];
  noun: string;
  selected: string;
  onSelect: (slot: string) => void;
  onReject: (notice: ScheduleNotice) => void;
}) {
  const scroller = useRef<ScrollView>(null);

  useEffect(() => {
    const index = TIME_SLOTS.indexOf(selected);
    if (index >= 0) {
      scroller.current?.scrollTo({ x: Math.max(0, index * 80 - 16), animated: false });
    }
  }, [selected]);

  return (
    <View className="gap-2">
      <Text className="font-body-medium text-sm text-ink">{title}</Text>
      <ScrollView
        horizontal
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        ref={scroller}
        contentContainerStyle={{ gap: 8, paddingRight: 8 }}
      >
        {states.map((state) => (
          <SlotChip
            key={state.slot}
            state={state}
            label={`${noun} ${state.slot}`}
            onPress={() => {
              if (!state.enabled) {
                if (state.reason) {
                  onReject(state.reason);
                }
                return;
              }
              onSelect(state.slot);
            }}
          />
        ))}
      </ScrollView>
    </View>
  );
}

export function TimeSlots({
  pickupKey,
  dropoffKey,
  pickupTime,
  dropoffTime,
  windows,
  now,
  onPickup,
  onDropoff,
  onReject,
}: TimeSlotsProps) {
  const pickups = pickupSlotState(pickupKey, dropoffKey, pickupTime, dropoffTime, windows, now);
  const dropoffs = dropoffSlotState(pickupKey, dropoffKey, pickupTime, dropoffTime, windows, now);

  return (
    <GlassCard>
      <View className="gap-4">
        <View className="flex-row items-center gap-2">
          <Clock color={colors.muted} size={18} strokeWidth={1.75} />
          <Text className="font-heading text-xl text-ink">Saat</Text>
        </View>
        <SlotRow title="Alış saati" noun="Alış" states={pickups} selected={pickupTime} onSelect={onPickup} onReject={onReject} />
        <SlotRow title="Teslim saati" noun="Teslim" states={dropoffs} selected={dropoffTime} onSelect={onDropoff} onReject={onReject} />
        <Text className="font-body text-sm leading-5 text-muted">Saatler 30 dakikada bir, 08:00–20:00 arasındadır.</Text>
      </View>
    </GlassCard>
  );
}
