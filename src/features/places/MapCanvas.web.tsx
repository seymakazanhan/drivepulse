import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";

import { colors } from "../../theme/tokens";

import type { NearbyPlace } from "./match";
import { frameFor, project, TILE_SIZE } from "./projection";

type MapCanvasProps = {
  origin: { latitude: number; longitude: number };
  places: NearbyPlace[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

type Tile = {
  key: string;
  url: string;
  left: number;
  top: number;
};

function tilesFor(center: { x: number; y: number }, zoom: number, width: number, height: number): Tile[] {
  const left = center.x - width / 2;
  const top = center.y - height / 2;
  const minX = Math.floor(left / TILE_SIZE);
  const maxX = Math.floor((left + width) / TILE_SIZE);
  const minY = Math.floor(top / TILE_SIZE);
  const maxY = Math.floor((top + height) / TILE_SIZE);
  const size = 2 ** zoom;
  const tiles: Tile[] = [];
  for (let x = minX; x <= maxX; x += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      if (y < 0 || y >= size || tiles.length >= 25) {
        continue;
      }
      const wrapped = ((x % size) + size) % size;
      tiles.push({
        key: `${zoom}-${wrapped}-${y}-${x}`,
        url: `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${zoom}/${y}/${wrapped}`,
        left: x * TILE_SIZE - left,
        top: y * TILE_SIZE - top,
      });
    }
  }
  return tiles;
}

export function MapCanvas({ origin, places, selectedId, onSelect }: MapCanvasProps) {
  const [box, setBox] = useState({ width: 360, height: 240 });
  const selected = places.find((place) => place.id === selectedId) ?? null;
  const frame = frameFor(origin, selected, box.width, box.height);
  const center = project(frame.center.latitude, frame.center.longitude, frame.zoom);
  const tiles = tilesFor(center, frame.zoom, box.width, box.height);
  const user = project(origin.latitude, origin.longitude, frame.zoom);

  return (
    <View
      className="flex-1 bg-background"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0) {
          setBox({ width, height });
        }
      }}
    >
      {tiles.map((tile) => (
        <Image
          key={tile.key}
          source={{ uri: tile.url }}
          cachePolicy="memory-disk"
          contentFit="cover"
          accessibilityLabel=""
          style={{ position: "absolute", width: TILE_SIZE, height: TILE_SIZE, left: tile.left, top: tile.top }}
        />
      ))}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: user.x - center.x + box.width / 2 - 8,
          top: user.y - center.y + box.height / 2 - 8,
          width: 16,
          height: 16,
          borderRadius: 8,
          backgroundColor: colors.secondary,
          borderWidth: 2,
          borderColor: colors.onSecondary,
        }}
      />
      {places.map((place) => {
        const point = project(place.latitude, place.longitude, frame.zoom);
        const selectedPin = place.id === selectedId;
        return (
          <Pressable
            key={place.id}
            accessibilityRole="button"
            accessibilityLabel={place.name}
            accessibilityState={{ selected: selectedPin }}
            onPress={() => onSelect(place.id)}
            style={{
              position: "absolute",
              left: point.x - center.x + box.width / 2 - 22,
              top: point.y - center.y + box.height / 2 - 22,
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: selectedPin ? 18 : 14,
                height: selectedPin ? 18 : 14,
                borderRadius: 9,
                backgroundColor: selectedPin ? colors.secondary : colors.muted,
                borderWidth: 2,
                borderColor: colors.onSecondary,
              }}
            />
          </Pressable>
        );
      })}
      <View pointerEvents="none" className="absolute bottom-2 left-2">
        <Text className="font-body text-xs text-muted">Harita © Esri © OpenStreetMap</Text>
      </View>
    </View>
  );
}
