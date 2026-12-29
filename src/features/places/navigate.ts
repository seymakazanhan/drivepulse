export type DirectionLinks = {
  apple: string;
  google: string;
  googleApp: string;
};

export function directionLinks(latitude: number, longitude: number): DirectionLinks | null {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return null;
  }
  const destination = `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
  return {
    apple: `http://maps.apple.com/?daddr=${destination}&dirflg=d`,
    google: `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`,
    googleApp: `comgooglemaps://?daddr=${destination}&directionsmode=driving`,
  };
}

export function directionTarget(platform: "ios" | "android" | "web", links: DirectionLinks, googleAppInstalled: boolean): string {
  if (platform === "ios") {
    return googleAppInstalled ? links.googleApp : links.apple;
  }
  return links.google;
}
