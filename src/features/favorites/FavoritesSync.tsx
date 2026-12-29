import { useEffect } from "react";

import { useAuthStore } from "../auth/store";

import { useFavoritesStore } from "./store";

export function FavoritesSync() {
  const initialized = useAuthStore((state) => state.initialized);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const sync = useFavoritesStore((state) => state.sync);

  useEffect(() => {
    if (!initialized) {
      return;
    }
    sync(userId);
  }, [initialized, sync, userId]);

  return null;
}
