import { useMemo } from "react";
import { useLocalSearchParams } from "expo-router";

import { RequireAuth } from "../src/features/auth/RequireAuth";
import { formatPsiValue } from "../src/features/cars/labels";
import { parseMechanicContext, readParam } from "../src/features/diagnostics/context";
import { MechanicScreen } from "../src/features/vision/MechanicScreen";

export default function AiMechanicScreen() {
  const params = useLocalSearchParams<{
    brand?: string | string[];
    model?: string | string[];
    psi?: string | string[];
    carId?: string | string[];
    bookingId?: string | string[];
  }>();
  const brand = readParam(params.brand);
  const model = readParam(params.model);
  const psi = readParam(params.psi);
  const carId = readParam(params.carId);
  const bookingId = readParam(params.bookingId);
  const context = useMemo(
    () => parseMechanicContext({ brand, model, psi, carId, bookingId }),
    [bookingId, brand, carId, model, psi],
  );
  const psiLabel = context ? formatPsiValue(context.psi) : null;

  return (
    <RequireAuth>
      <MechanicScreen context={context} psiLabel={psiLabel} />
    </RequireAuth>
  );
}
