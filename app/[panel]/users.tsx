import { AdminUsersScreen } from "../../src/features/admin/AdminUsersScreen";
import { RequireSuperAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminUsersRoute() {
  return (
    <RequireSuperAdmin>
      <AdminUsersScreen />
    </RequireSuperAdmin>
  );
}
