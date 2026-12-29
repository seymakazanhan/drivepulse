import { RequireAuth } from "../../src/features/auth/RequireAuth";
import { HostListingsScreen } from "../../src/features/listings/HostListingsScreen";

export default function HostRoute() {
  return (
    <RequireAuth>
      <HostListingsScreen />
    </RequireAuth>
  );
}
