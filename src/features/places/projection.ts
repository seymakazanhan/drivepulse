import type { LatLng } from "./match";

export const TILE_SIZE = 256;

export function project(latitude: number, longitude: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * 2 ** zoom;
  const x = ((longitude + 180) / 360) * scale;
  const sine = Math.min(Math.max(Math.sin((latitude * Math.PI) / 180), -0.9999), 0.9999);
  const y = (0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function frameFor(origin: LatLng, target: LatLng | null, width: number, height: number): { zoom: number; center: LatLng } {
  if (!target || width < 32 || height < 32) {
    return { zoom: 15, center: origin };
  }
  const center = {
    latitude: (origin.latitude + target.latitude) / 2,
    longitude: (origin.longitude + target.longitude) / 2,
  };
  let zoom = 16;
  while (zoom > 11) {
    const from = project(origin.latitude, origin.longitude, zoom);
    const to = project(target.latitude, target.longitude, zoom);
    if (Math.abs(from.x - to.x) <= width * 0.7 && Math.abs(from.y - to.y) <= height * 0.7) {
      break;
    }
    zoom -= 1;
  }
  return { zoom, center };
}

export function regionFor(origin: LatLng, target: LatLng) {
  return {
    latitude: (origin.latitude + target.latitude) / 2,
    longitude: (origin.longitude + target.longitude) / 2,
    latitudeDelta: Math.min(0.4, Math.max(0.012, Math.abs(origin.latitude - target.latitude) * 2.4)),
    longitudeDelta: Math.min(0.4, Math.max(0.012, Math.abs(origin.longitude - target.longitude) * 2.4)),
  };
}
