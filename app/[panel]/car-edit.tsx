import { AdminCarEditScreen } from "../../src/features/admin/AdminCarEditScreen";
import { RequireSuperAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminCarEditRoute() {
  return (
    <RequireSuperAdmin>
      <AdminCarEditScreen />
    </RequireSuperAdmin>
  );
}
