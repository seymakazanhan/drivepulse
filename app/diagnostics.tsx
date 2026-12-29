import { RequireAuth } from "../src/features/auth/RequireAuth";
import { HistoryScreen } from "../src/features/diagnostics/HistoryScreen";

export default function DiagnosticsRoute() {
  return (
    <RequireAuth>
      <HistoryScreen />
    </RequireAuth>
  );
}
