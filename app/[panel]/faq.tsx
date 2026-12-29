import { AdminFaqScreen } from "../../src/features/admin/AdminFaqScreen";
import { RequireSuperAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminFaqRoute() {
  return (
    <RequireSuperAdmin>
      <AdminFaqScreen />
    </RequireSuperAdmin>
  );
}
