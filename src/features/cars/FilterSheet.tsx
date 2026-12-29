import { Pressable, Text, View } from "react-native";

import { BottomSheet } from "../../components/ui/BottomSheet";
import { TextField } from "../../components/ui/TextField";
import type { FuelType, Transmission } from "../../services/database.types";
import { STATIONS, type StationId } from "../rental/terms";

import {
  PRICE_CEILING,
  PRICE_FLOOR,
  type FuelFilter,
  type StationFilter,
  type TransmissionFilter,
  hasDetailFilters,
} from "./filter";
import { labelFuel, labelTransmission } from "./labels";
import { PriceRangeSlider } from "./PriceRangeSlider";

export type TripFilter = {
  minPrice: number;
  maxPrice: number;
  transmission: TransmissionFilter;
  fuel: FuelFilter;
  pickupStation: StationFilter;
  returnStation: StationFilter;
  pickupDate: string;
  dropoffDate: string;
  pickupTime: string;
  dropoffTime: string;
};

type FilterSheetProps = {
  visible: boolean;
  draft: TripFilter;
  onClose: () => void;
  onChange: (next: TripFilter) => void;
};

const HOURS = ["08:00", "10:00", "12:00", "14:00", "16:00", "18:00", "20:00"];

const transmissions: { id: TransmissionFilter; label: string }[] = [
  { id: "all", label: "Tümü" },
  { id: "automatic", label: labelTransmission("automatic" satisfies Transmission) },
  { id: "manual", label: labelTransmission("manual" satisfies Transmission) },
];

const fuels: { id: FuelFilter; label: string }[] = [
  { id: "all", label: "Tümü" },
  { id: "gasoline", label: labelFuel("gasoline" satisfies FuelType) },
  { id: "diesel", label: labelFuel("diesel" satisfies FuelType) },
  { id: "hybrid", label: labelFuel("hybrid" satisfies FuelType) },
  { id: "electric", label: labelFuel("electric" satisfies FuelType) },
];

function ChoiceChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`rounded-full border px-4 py-2 ${selected ? "border-secondary bg-secondary" : "border-slate-800 bg-background"}`}
    >
      <Text className={`font-body-medium text-sm ${selected ? "text-onSecondary" : "text-ink"}`}>{label}</Text>
    </Pressable>
  );
}

export function FilterSheet({ visible, draft, onClose, onChange }: FilterSheetProps) {
  const { minPrice, maxPrice, transmission, fuel, pickupStation, returnStation, pickupDate, dropoffDate, pickupTime, dropoffTime } = draft;
  const active = hasDetailFilters({ minPrice, maxPrice, transmission, fuel, pickupStation, returnStation }) || pickupDate.length > 0 || dropoffDate.length > 0;

  return (
    <BottomSheet visible={visible} title="Filtreler" onClose={onClose}>
      <View className="gap-2">
        <Text className="font-body-medium text-sm text-muted">Günlük fiyat</Text>
        <PriceRangeSlider
          min={minPrice}
          max={maxPrice}
          onChange={(nextMin, nextMax) => onChange({ ...draft, minPrice: nextMin, maxPrice: nextMax })}
        />
      </View>

      <View className="gap-2">
        <Text className="font-body-medium text-sm text-muted">Vites</Text>
        <View className="flex-row flex-wrap gap-2">
          {transmissions.map((option) => (
            <ChoiceChip
              key={option.id}
              label={option.label}
              selected={transmission === option.id}
              onPress={() => onChange({ ...draft, transmission: option.id })}
            />
          ))}
        </View>
      </View>

      <View className="gap-2">
        <Text className="font-body-medium text-sm text-muted">Yakıt</Text>
        <View className="flex-row flex-wrap gap-2">
          {fuels.map((option) => (
            <ChoiceChip
              key={option.id}
              label={option.label}
              selected={fuel === option.id}
              onPress={() => onChange({ ...draft, fuel: option.id })}
            />
          ))}
        </View>
      </View>

      <View className="gap-2">
        <Text className="font-body-medium text-sm text-muted">Alış noktası</Text>
        <View className="flex-row flex-wrap gap-2">
          <ChoiceChip label="Tümü" selected={pickupStation === "all"} onPress={() => onChange({ ...draft, pickupStation: "all" })} />
          {STATIONS.map((station) => (
            <ChoiceChip
              key={station.id}
              label={station.label}
              selected={pickupStation === station.id}
              onPress={() => onChange({ ...draft, pickupStation: station.id satisfies StationId })}
            />
          ))}
        </View>
      </View>

      <View className="gap-2">
        <Text className="font-body-medium text-sm text-muted">İade noktası</Text>
        <View className="flex-row flex-wrap gap-2">
          <ChoiceChip label="Tümü" selected={returnStation === "all"} onPress={() => onChange({ ...draft, returnStation: "all" })} />
          {STATIONS.map((station) => (
            <ChoiceChip
              key={`return-${station.id}`}
              label={station.label}
              selected={returnStation === station.id}
              onPress={() => onChange({ ...draft, returnStation: station.id })}
            />
          ))}
        </View>
        <Text className="font-body text-sm leading-5 text-muted">
          Farklı iade noktası seçilirse araç alış noktasından çıkar. Ek tek yön ücreti yok.
        </Text>
      </View>

      <View className="gap-3">
        <Text className="font-body-medium text-sm text-muted">Tarih ve saat</Text>
        <TextField label="Alış tarihi" value={pickupDate} onChangeText={(value) => onChange({ ...draft, pickupDate: value })} placeholder="YYYY-AA-GG" maxLength={10} />
        <View className="flex-row flex-wrap gap-2">
          {HOURS.map((hour) => (
            <ChoiceChip key={`pickup-${hour}`} label={hour} selected={pickupTime === hour} onPress={() => onChange({ ...draft, pickupTime: hour })} />
          ))}
        </View>
        <TextField label="İade tarihi" value={dropoffDate} onChangeText={(value) => onChange({ ...draft, dropoffDate: value })} placeholder="YYYY-AA-GG" maxLength={10} />
        <View className="flex-row flex-wrap gap-2">
          {HOURS.map((hour) => (
            <ChoiceChip key={`drop-${hour}`} label={hour} selected={dropoffTime === hour} onPress={() => onChange({ ...draft, dropoffTime: hour })} />
          ))}
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={!active}
        onPress={() =>
          onChange({
            minPrice: PRICE_FLOOR,
            maxPrice: PRICE_CEILING,
            transmission: "all",
            fuel: "all",
            pickupStation: "all",
            returnStation: "all",
            pickupDate: "",
            dropoffDate: "",
            pickupTime: "10:00",
            dropoffTime: "10:00",
          })
        }
        className={`items-center rounded-2xl border border-slate-800 px-4 py-4 ${active ? "" : "opacity-40"}`}
      >
        <Text className="font-body-medium text-base text-ink">Filtreleri temizle</Text>
      </Pressable>
    </BottomSheet>
  );
}
