import { create } from "zustand";

import { addFavorite, FAVORITE_SAVE_ERROR, FAVORITES_LOAD_ERROR, fetchFavoriteCarIds, removeFavorite } from "../cars/api";

import { applyOptimistic, mergeFavoriteIds } from "./logic";

type FavoritesState = {
  userId: string | null;
  ids: string[];
  status: "idle" | "loading" | "ready" | "error";
  notice: string | null;
  revision: number;
  sync: (userId: string | null) => void;
  toggle: (carId: string) => Promise<"auth" | "ok">;
  clearNotice: () => void;
};

const pending = new Map<string, boolean>();
const chains = new Map<string, Promise<void>>();
let syncGeneration = 0;
let syncAbort: AbortController | null = null;

function enqueue(carId: string, task: () => Promise<void>): Promise<void> {
  const prev = chains.get(carId) ?? Promise.resolve();
  const next = prev.then(task, task);
  chains.set(carId, next);
  return next;
}

export const useFavoritesStore = create<FavoritesState>((set, get) => ({
  userId: null,
  ids: [],
  status: "idle",
  notice: null,
  revision: 0,
  clearNotice: () => set({ notice: null }),
  sync: (userId) => {
    const generation = ++syncGeneration;
    syncAbort?.abort();
    const controller = new AbortController();
    syncAbort = controller;
    const previous = get().userId;
    if (previous !== userId) {
      pending.clear();
      chains.clear();
      set({
        userId,
        ids: [],
        status: userId ? "loading" : "ready",
        notice: null,
        revision: 0,
      });
    }
    if (!userId) {
      return;
    }

    fetchFavoriteCarIds(userId, controller.signal)
      .then((serverIds) => {
        if (generation !== syncGeneration) {
          return;
        }
        set({ ids: mergeFavoriteIds(serverIds, pending), status: "ready" });
      })
      .catch((error: unknown) => {
        if (generation !== syncGeneration || controller.signal.aborted) {
          return;
        }
        const message = error instanceof Error ? error.message : FAVORITES_LOAD_ERROR;
        if (get().status === "ready") {
          set({ notice: message });
          return;
        }
        set({ status: "error", notice: message });
      });
  },
  toggle: (carId) => {
    const userId = get().userId;
    if (!userId) {
      return Promise.resolve("auth");
    }
    const want = !get().ids.includes(carId);
    pending.set(carId, want);
    set((state) => ({
      ids: applyOptimistic(state.ids, carId, want),
      notice: null,
    }));

    return enqueue(carId, async () => {
      try {
        if (want) {
          await addFavorite(userId, carId);
        } else {
          await removeFavorite(userId, carId);
        }
        if (pending.get(carId) === want) {
          pending.delete(carId);
          set((state) => ({ revision: state.revision + 1 }));
        }
      } catch (error) {
        if (pending.get(carId) !== want) {
          return;
        }
        pending.delete(carId);
        const message = error instanceof Error ? error.message : FAVORITE_SAVE_ERROR;
        set((state) => ({
          ids: applyOptimistic(state.ids, carId, !want),
          notice: message,
          revision: state.revision + 1,
        }));
      }
    }).then(() => "ok" as const);
  },
}));
