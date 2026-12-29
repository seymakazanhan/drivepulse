import { AdminCarsScreen } from "../../src/features/admin/AdminCarsScreen";
import { RequireSuperAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminCarsRoute() {
  return (
    <RequireSuperAdmin>
      <AdminCarsScreen />
    </RequireSuperAdmin>
  );
}
