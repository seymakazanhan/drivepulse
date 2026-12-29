import { RequireAuth } from "../../src/features/auth/RequireAuth";
import { HostCarEditScreen } from "../../src/features/listings/HostCarEditScreen";

export default function HostCarEditRoute() {
  return (
    <RequireAuth>
      <HostCarEditScreen />
    </RequireAuth>
  );
}
