import { RequireAuth } from "../src/features/auth/RequireAuth";
import { BookingsScreen } from "../src/features/trips/BookingsScreen";

export default function BookingsRoute() {
  return (
    <RequireAuth>
      <BookingsScreen />
    </RequireAuth>
  );
}
