import { ProfileScreen } from "../src/features/account/ProfileScreen";
import { RequireAuth } from "../src/features/auth/RequireAuth";

export default function ProfileRoute() {
  return (
    <RequireAuth>
      <ProfileScreen />
    </RequireAuth>
  );
}
