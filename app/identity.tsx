import { IdentityScreen } from "../src/features/account/IdentityScreen";
import { RequireAuth } from "../src/features/auth/RequireAuth";

export default function IdentityRoute() {
  return (
    <RequireAuth>
      <IdentityScreen />
    </RequireAuth>
  );
}
