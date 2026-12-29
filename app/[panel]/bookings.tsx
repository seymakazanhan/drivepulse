import { AdminBookingsScreen } from "../../src/features/admin/AdminBookingsScreen";
import { RequireAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminBookingsRoute() {
  return (
    <RequireAdmin>
      <AdminBookingsScreen />
    </RequireAdmin>
  );
}
