import { AdminAuditScreen } from "../../src/features/admin/AdminAuditScreen";
import { RequireSuperAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminAuditRoute() {
  return (
    <RequireSuperAdmin>
      <AdminAuditScreen />
    </RequireSuperAdmin>
  );
}
