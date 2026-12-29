module.exports = ({ config }) => {
  const sdkKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_SDK_KEY?.trim() ?? "";
  const serverReady = (process.env.GOOGLE_MAPS_API_KEY?.trim() ?? "").length >= 20;
  const enabled = sdkKey.length >= 20 || serverReady;
  const extra = typeof config.extra === "object" && config.extra != null ? config.extra : {};
  const next = {
    ...config,
    extra: { ...extra, googleMaps: enabled },
  };
  if (sdkKey.length < 20) {
    return next;
  }
  return {
    ...next,
    ios: {
      ...config.ios,
      config: {
        ...(config.ios?.config ?? {}),
        googleMapsApiKey: sdkKey,
      },
    },
    android: {
      ...config.android,
      config: {
        ...(config.android?.config ?? {}),
        googleMaps: { apiKey: sdkKey },
      },
    },
  };
};
