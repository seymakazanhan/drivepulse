export function applyOptimistic(ids: readonly string[], carId: string, want: boolean): string[] {
  const next = ids.filter((id) => id !== carId);
  if (want) {
    next.push(carId);
  }
  return next;
}

export function mergeFavoriteIds(serverIds: readonly string[], pending: ReadonlyMap<string, boolean>): string[] {
  const merged = new Set(serverIds);
  for (const [carId, want] of pending) {
    if (want) {
      merged.add(carId);
    } else {
      merged.delete(carId);
    }
  }
  return [...merged];
}
