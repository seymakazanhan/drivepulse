import { AdminLicensesScreen } from "../../src/features/admin/AdminLicensesScreen";
import { RequireAdmin } from "../../src/features/admin/RequireAdmin";

export default function AdminLicensesRoute() {
  return (
    <RequireAdmin>
      <AdminLicensesScreen />
    </RequireAdmin>
  );
}
