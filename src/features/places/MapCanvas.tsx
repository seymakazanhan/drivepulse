import { useEffect, useRef } from "react";
import { Platform, Text, View } from "react-native";
import Constants from "expo-constants";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";

import { colors } from "../../theme/tokens";

import { DARK_MAP_STYLE } from "./darkMap";
import type { NearbyPlace } from "./match";
import { regionFor } from "./projection";

type MapCanvasProps = {
  origin: { latitude: number; longitude: number };
  places: NearbyPlace[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function googleMapsReady(): boolean {
  const extra = Constants.expoConfig?.extra;
  return typeof extra === "object" && extra != null && "googleMaps" in extra && extra.googleMaps === true;
}

export function MapCanvas({ origin, places, selectedId, onSelect }: MapCanvasProps) {
  const mapRef = useRef<MapView>(null);
  const selected = places.find((place) => place.id === selectedId) ?? places[0] ?? origin;
  const region = regionFor(origin, selected);
  const { latitude, longitude, latitudeDelta, longitudeDelta } = region;
  const mapsReady = googleMapsReady();

  useEffect(() => {
    mapRef.current?.animateToRegion({ latitude, longitude, latitudeDelta, longitudeDelta }, 280);
  }, [latitude, longitude, latitudeDelta, longitudeDelta]);

  if (Platform.OS === "android" && !mapsReady) {
    return (
      <View className="flex-1 items-center justify-center bg-background px-4">
        <Text className="text-center font-body text-base leading-6 text-muted">
          Harita bu cihazda şu an açılamıyor. Aşağıdaki listeden yeri seçip yol tarifini başlatabilirsin.
        </Text>
      </View>
    );
  }

  return (
    <MapView
      ref={mapRef}
      style={{ flex: 1 }}
      provider={mapsReady ? PROVIDER_GOOGLE : undefined}
      customMapStyle={DARK_MAP_STYLE}
      userInterfaceStyle="dark"
      initialRegion={region}
      showsUserLocation
      showsMyLocationButton={false}
      showsCompass={false}
      toolbarEnabled={false}
      pitchEnabled={false}
      loadingEnabled
      loadingBackgroundColor={colors.background}
      loadingIndicatorColor={colors.secondary}
    >
      <Marker coordinate={origin} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false}>
        <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: colors.secondary, borderWidth: 2, borderColor: colors.onSecondary }} />
      </Marker>
      {places.map((place) => (
        <Marker
          key={place.id}
          coordinate={{ latitude: place.latitude, longitude: place.longitude }}
          pinColor={place.id === selectedId ? colors.secondary : colors.muted}
          title={place.name}
          onPress={() => onSelect(place.id)}
        />
      ))}
    </MapView>
  );
}
