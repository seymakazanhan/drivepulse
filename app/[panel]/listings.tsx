import { AdminListingsScreen } from "../../src/features/admin/AdminListingsScreen";
import { RequireSuperAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminListingsRoute() {
  return (
    <RequireSuperAdmin>
      <AdminListingsScreen />
    </RequireSuperAdmin>
  );
}
