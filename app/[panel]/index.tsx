import { RequireAdmin } from "../../src/features/admin/RequireAdmin";
import { AdminHomeScreen } from "../../src/features/admin/AdminHomeScreen";

export default function AdminRoute() {
  return (
    <RequireAdmin>
      <AdminHomeScreen />
    </RequireAdmin>
  );
}
