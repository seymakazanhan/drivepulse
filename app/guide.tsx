import { useMemo } from "react";
import { useLocalSearchParams } from "expo-router";

import { RequireAuth } from "../src/features/auth/RequireAuth";
import { GuideScreen } from "../src/features/places/GuideScreen";
import { parseGuideRequest } from "../src/features/places/params";

export default function GuideRoute() {
  const params = useLocalSearchParams<{
    service?: string | string[];
    psi?: string | string[];
    brand?: string | string[];
    model?: string | string[];
    action?: string | string[];
    title?: string | string[];
  }>();
  const request = useMemo(
    () =>
      parseGuideRequest({
        service: params.service,
        psi: params.psi,
        brand: params.brand,
        model: params.model,
        action: params.action,
        title: params.title,
      }),
    [params.action, params.brand, params.model, params.psi, params.service, params.title],
  );

  return (
    <RequireAuth>
      <GuideScreen request={request} />
    </RequireAuth>
  );
}
