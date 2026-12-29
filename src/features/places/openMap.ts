import { Linking, Platform } from "react-native";

import { PLACES_NAV } from "./errors";
import { directionLinks, directionTarget } from "./navigate";

export async function startDirections(latitude: number, longitude: number): Promise<void> {
  const links = directionLinks(latitude, longitude);
  if (!links) {
    throw new Error(PLACES_NAV);
  }
  const googleAppInstalled = Platform.OS === "ios" ? await Linking.canOpenURL(links.googleApp).catch(() => false) : false;
  const platform = Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";
  const opened = await Linking.openURL(directionTarget(platform, links, googleAppInstalled))
    .then(() => true)
    .catch(() => false);
  if (!opened) {
    throw new Error(PLACES_NAV);
  }
}
