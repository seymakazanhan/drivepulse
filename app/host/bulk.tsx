import { RequireAuth } from "../../src/features/auth/RequireAuth";
import { HostBulkScreen } from "../../src/features/listings/HostBulkScreen";

export default function HostBulkRoute() {
  return (
    <RequireAuth>
      <HostBulkScreen />
    </RequireAuth>
  );
}
