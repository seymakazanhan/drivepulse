import { FavoritesScreen } from "../src/features/favorites/FavoritesScreen";
import { RequireAuth } from "../src/features/auth/RequireAuth";

export default function FavoritesRoute() {
  return (
    <RequireAuth>
      <FavoritesScreen />
    </RequireAuth>
  );
}
