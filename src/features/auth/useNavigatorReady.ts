import { useRootNavigationState } from "expo-router";

export function useNavigatorReady(): boolean {
  const state = useRootNavigationState();
  return Boolean(state?.key);
}
