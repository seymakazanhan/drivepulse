export type MapStyleRule = {
  featureType?: string;
  elementType?: string;
  stylers: Array<Record<string, string>>;
};

export const DARK_MAP_STYLE: MapStyleRule[] = [
  { elementType: "geometry", stylers: [{ color: "#0B1528" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#9FB3CE" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0B1528" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#233658" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#14223D" }] },
  { featureType: "poi", elementType: "labels.text.fill", stylers: [{ color: "#9FB3CE" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#101C33" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#14223D" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#233658" }] },
  { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#9FB3CE" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0E1A30" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#9FB3CE" }] },
];
