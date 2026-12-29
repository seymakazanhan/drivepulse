export const MAX_ACCURACY_METERS = 150;

export type Fix = {
  latitude: number;
  longitude: number;
  accuracy: number | null;
};

export function acceptFix(input: { latitude: number; longitude: number; accuracy?: number | null }): Fix | null {
  if (!Number.isFinite(input.latitude) || input.latitude < -90 || input.latitude > 90) {
    return null;
  }
  if (!Number.isFinite(input.longitude) || input.longitude < -180 || input.longitude > 180) {
    return null;
  }
  const accuracy = input.accuracy ?? null;
  if (accuracy != null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > MAX_ACCURACY_METERS)) {
    return null;
  }
  return { latitude: input.latitude, longitude: input.longitude, accuracy };
}
