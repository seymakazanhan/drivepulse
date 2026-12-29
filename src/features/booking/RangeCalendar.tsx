import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import {
  dateKey,
  dayAvailability,
  formatDayLabel,
  formatMonthTitle,
  monthCells,
  selectionRole,
  WEEKDAYS,
  type BusyWindow,
} from "./schedule";

type RangeCalendarProps = {
  year: number;
  month: number;
  now: Date;
  windows: readonly BusyWindow[];
  pickupKey: string | null;
  dropoffKey: string | null;
  onDay: (key: string) => void;
  onMonth: (delta: number) => void;
};

function Tap({
  label,
  onPress,
  children,
  selected = false,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
  selected?: boolean;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={onPress}
        onPressIn={() => {
          scale.value = withTiming(0.94, { duration: 120 });
        }}
        onPressOut={() => {
          scale.value = withTiming(1, { duration: 160 });
        }}
        hitSlop={4}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function DayCell({
  dayKey,
  day,
  now,
  windows,
  pickupKey,
  dropoffKey,
  onDay,
}: {
  dayKey: string;
  day: number;
  now: Date;
  windows: readonly BusyWindow[];
  pickupKey: string | null;
  dropoffKey: string | null;
  onDay: (key: string) => void;
}) {
  const kind = dayAvailability(dayKey, windows, now);
  const role = selectionRole(dayKey, pickupKey, dropoffKey);
  const endpoint = role === "single" || role === "start" || role === "end";
  const blocked = kind === "past" || kind === "closed" || kind === "busy";
  const label = formatDayLabel(dayKey);
  const stateLabel = kind === "busy" ? "dolu" : kind === "past" || kind === "closed" ? "seçilemez" : "müsait";
  const barClass =
    role === "start" ? "bg-secondary/15 rounded-l-full" : role === "end" ? "bg-secondary/15 rounded-r-full" : role === "middle" ? "bg-secondary/15" : "";
  const textClass = endpoint
    ? "font-body-medium text-sm text-onSecondary"
    : blocked
      ? kind === "busy"
        ? "font-body text-sm text-urgency-stop"
        : "font-body text-sm text-muted"
      : "font-body-medium text-sm text-ink";

  return (
    <View className={`h-11 w-full items-center justify-center ${barClass}`}>
      <Tap label={`${label}, ${stateLabel}`} selected={endpoint} onPress={() => onDay(dayKey)}>
        <View
          className={`h-11 w-11 items-center justify-center rounded-full ${endpoint ? "bg-secondary" : ""} ${
            !endpoint && dayKey === dateKey(now) && kind === "open" ? "border border-secondary" : ""
          } ${blocked ? "opacity-50" : ""}`}
        >
          <Text className={textClass}>{day}</Text>
        </View>
      </Tap>
    </View>
  );
}

function Legend({ swatch, label }: { swatch: string; label: string }) {
  return (
    <View className="flex-row items-center gap-2">
      <View className={`h-2 w-2 rounded-full ${swatch}`} />
      <Text className="font-body text-xs text-muted">{label}</Text>
    </View>
  );
}

export function RangeCalendar({ year, month, now, windows, pickupKey, dropoffKey, onDay, onMonth }: RangeCalendarProps) {
  const cells = monthCells(year, month);

  return (
    <GlassCard>
      <View className="gap-4">
        <View className="flex-row items-center justify-between">
          <Tap label="Önceki ay" onPress={() => onMonth(-1)}>
            <View className="h-11 w-11 items-center justify-center rounded-full border border-slate-800">
              <ChevronLeft color={colors.ink} size={18} strokeWidth={1.75} />
            </View>
          </Tap>
          <Text className="font-heading text-lg text-ink">{formatMonthTitle(year, month)}</Text>
          <Tap label="Sonraki ay" onPress={() => onMonth(1)}>
            <View className="h-11 w-11 items-center justify-center rounded-full border border-slate-800">
              <ChevronRight color={colors.ink} size={18} strokeWidth={1.75} />
            </View>
          </Tap>
        </View>
        <View className="flex-row">
          {WEEKDAYS.map((label) => (
            <View key={label} className="flex-1 items-center">
              <Text className="font-body text-xs text-muted">{label}</Text>
            </View>
          ))}
        </View>
        <View className="gap-1">
          {Array.from({ length: cells.length / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7)).map((week, row) => (
            <View key={`week-${row}`} className="flex-row">
              {week.map((cell, index) => (
                <View key={cell?.key ?? `empty-${row}-${index}`} className="flex-1 items-center">
                  {cell ? (
                    <DayCell
                      dayKey={cell.key}
                      day={cell.day}
                      now={now}
                      windows={windows}
                      pickupKey={pickupKey}
                      dropoffKey={dropoffKey}
                      onDay={onDay}
                    />
                  ) : (
                    <View className="h-11" />
                  )}
                </View>
              ))}
            </View>
          ))}
        </View>
        <View className="flex-row gap-4">
          <Legend swatch="bg-muted" label="Geçmiş" />
          <Legend swatch="bg-urgency-stop" label="Dolu" />
          <Legend swatch="bg-secondary" label="Seçili" />
        </View>
        <Text className="font-body text-sm leading-5 text-muted">Geçmiş tarihler ve dolu günler seçilemez.</Text>
      </View>
    </GlassCard>
  );
}
