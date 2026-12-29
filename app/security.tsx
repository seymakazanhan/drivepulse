import { SecurityScreen } from "../src/features/account/SecurityScreen";
import { RequireAuth } from "../src/features/auth/RequireAuth";

export default function SecurityRoute() {
  return (
    <RequireAuth>
      <SecurityScreen />
    </RequireAuth>
  );
}
