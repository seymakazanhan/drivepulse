export const LOCAL_WEB_ORIGINS = [
  "http://localhost:8081",
  "http://127.0.0.1:8081",
  "http://localhost:8082",
  "http://127.0.0.1:8082",
  "http://localhost:19006",
  "http://127.0.0.1:19006",
];

export function allowedOrigin(origin) {
  if (!origin) {
    return null;
  }
  return LOCAL_WEB_ORIGINS.includes(origin) ? origin : null;
}

export const POSTGREST_CORS_ORIGINS = LOCAL_WEB_ORIGINS.join(",");
