import { AdminSupportScreen } from "../../src/features/admin/AdminSupportScreen";
import { RequireSuperAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminSupportRoute() {
  return (
    <RequireSuperAdmin>
      <AdminSupportScreen />
    </RequireSuperAdmin>
  );
}
