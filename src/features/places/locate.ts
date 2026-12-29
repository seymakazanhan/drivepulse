import * as Location from "expo-location";

import { PLACES_IMPRECISE, PLACES_PERMISSION, PLACES_SERVICES } from "./errors";
import { acceptFix, type Fix } from "./fix";

export async function readCurrentFix(): Promise<Fix> {
  const services = await Location.hasServicesEnabledAsync();
  if (!services) {
    throw new Error(PLACES_SERVICES);
  }
  const current = await Location.getForegroundPermissionsAsync();
  let status = current.status;
  if (status !== Location.PermissionStatus.GRANTED) {
    const asked = await Location.requestForegroundPermissionsAsync();
    status = asked.status;
  }
  if (status !== Location.PermissionStatus.GRANTED) {
    throw new Error(PLACES_PERMISSION);
  }
  try {
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
      // Web varsayılanı eski kaba konumu sonsuza kadar önbellekten verir. Anlık okuma taze olsun.
      maximumAge: 0,
    } as Location.LocationOptions);
    const fix = acceptFix({
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy,
    });
    if (!fix) {
      throw new Error(PLACES_IMPRECISE);
    }
    return fix;
  } catch (error) {
    if (error instanceof Error && (error.message === PLACES_IMPRECISE || error.message === PLACES_PERMISSION || error.message === PLACES_SERVICES)) {
      throw error;
    }
    throw new Error(PLACES_IMPRECISE);
  }
}
