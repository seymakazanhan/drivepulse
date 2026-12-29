import { useCallback, type ReactElement } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { Clock, MapPin } from "lucide-react-native";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { formatDistance, formatDuration, type NearbyPlace } from "./match";

type PlaceListProps = {
  places: NearbyPlace[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  header: ReactElement | null;
};

export function PlaceList({ places, selectedId, onSelect, header }: PlaceListProps) {
  const { width, height } = useWindowDimensions();
  const renderItem = useCallback(
    ({ item }: { item: NearbyPlace }) => {
      const selected = item.id === selectedId;
      return (
        <View className="pb-3">
          <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onSelect(item.id)}>
            <GlassCard>
              <View className="gap-2">
                {selected ? <View className="h-1 w-10 rounded-full bg-secondary" /> : null}
                <View className="flex-row items-center gap-2">
                  <MapPin color={selected ? colors.secondary : colors.muted} size={16} strokeWidth={1.75} />
                  <Text className="flex-1 font-heading-semibold text-base text-ink" numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text className={`font-body-medium text-sm ${item.openNow ? "text-ink" : "text-muted"}`}>{item.openNow ? "Açık" : "Kapalı"}</Text>
                </View>
                <View className="flex-row items-center gap-2">
                  <Clock color={colors.muted} size={14} strokeWidth={1.75} />
                  <Text className="font-body text-sm text-muted">
                    {formatDistance(item.distanceMeters)} · {formatDuration(item.durationSeconds)}
                  </Text>
                </View>
                {item.address ? (
                  <Text className="font-body text-sm text-muted" numberOfLines={1}>
                    {item.address}
                  </Text>
                ) : null}
              </View>
            </GlassCard>
          </Pressable>
        </View>
      );
    },
    [onSelect, selectedId],
  );

  return (
    <FlashList
      data={places}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      estimatedItemSize={120}
      estimatedListSize={{ width: Math.max(width - 32, 280), height: Math.max(height * 0.42, 240) }}
      extraData={selectedId}
      ListHeaderComponent={header}
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: 8 }}
    />
  );
}
