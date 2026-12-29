import { useRef, useState } from "react";
import { PanResponder, Text, View } from "react-native";

import { PRICE_CEILING, PRICE_FLOOR, PRICE_STEP } from "./filter";
import { formatPrice } from "./labels";

type PriceRangeSliderProps = {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
};

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function snap(value: number): number {
  const snapped = Math.round((value - PRICE_FLOOR) / PRICE_STEP) * PRICE_STEP + PRICE_FLOOR;
  return clamp(snapped, PRICE_FLOOR, PRICE_CEILING);
}

export function PriceRangeSlider({ min, max, onChange }: PriceRangeSliderProps) {
  const widthRef = useRef(1);
  const minRef = useRef(min);
  const maxRef = useRef(max);
  const onChangeRef = useRef(onChange);
  const [trackWidth, setTrackWidth] = useState(1);

  minRef.current = min;
  maxRef.current = max;
  onChangeRef.current = onChange;

  const priceFromDelta = (start: number, dx: number) => {
    const width = Math.max(widthRef.current, 1);
    const origin = ((start - PRICE_FLOOR) / (PRICE_CEILING - PRICE_FLOOR)) * width;
    const ratio = clamp((origin + dx) / width, 0, 1);
    return snap(PRICE_FLOOR + ratio * (PRICE_CEILING - PRICE_FLOOR));
  };
  const priceFromDeltaRef = useRef(priceFromDelta);
  priceFromDeltaRef.current = priceFromDelta;

  const minOrigin = useRef(min);
  const maxOrigin = useRef(max);

  const minPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        minOrigin.current = minRef.current;
      },
      onPanResponderMove: (_event, gesture) => {
        const next = priceFromDeltaRef.current(minOrigin.current, gesture.dx);
        onChangeRef.current(Math.min(next, maxRef.current - PRICE_STEP), maxRef.current);
      },
    }),
  ).current;

  const maxPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        maxOrigin.current = maxRef.current;
      },
      onPanResponderMove: (_event, gesture) => {
        const next = priceFromDeltaRef.current(maxOrigin.current, gesture.dx);
        onChangeRef.current(minRef.current, Math.max(next, minRef.current + PRICE_STEP));
      },
    }),
  ).current;

  const span = PRICE_CEILING - PRICE_FLOOR;
  const minX = ((min - PRICE_FLOOR) / span) * trackWidth;
  const maxX = ((max - PRICE_FLOOR) / span) * trackWidth;

  return (
    <View className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text className="font-body-medium text-sm text-ink">{formatPrice(min)}</Text>
        <Text className="font-body-medium text-sm text-ink">{formatPrice(max)}</Text>
      </View>
      <View
        className="h-11 justify-center"
        onLayout={(event) => {
          const next = event.nativeEvent.layout.width;
          if (next > 0) {
            widthRef.current = next;
            setTrackWidth(next);
          }
        }}
      >
        <View className="h-1 rounded-full bg-slate-800" />
        <View
          className="absolute h-1 rounded-full bg-secondary"
          style={{ left: minX, width: Math.max(maxX - minX, 0), top: 20 }}
        />
        <View
          {...minPan.panHandlers}
          accessibilityRole="adjustable"
          accessibilityLabel="En düşük günlük ücret"
          accessibilityValue={{ min: PRICE_FLOOR, max: PRICE_CEILING, now: min }}
          className="absolute h-7 w-7 rounded-full bg-secondary"
          style={{ left: minX - 14, top: 8 }}
        />
        <View
          {...maxPan.panHandlers}
          accessibilityRole="adjustable"
          accessibilityLabel="En yüksek günlük ücret"
          accessibilityValue={{ min: PRICE_FLOOR, max: PRICE_CEILING, now: max }}
          className="absolute h-7 w-7 rounded-full bg-secondary"
          style={{ left: maxX - 14, top: 8 }}
        />
      </View>
    </View>
  );
}
