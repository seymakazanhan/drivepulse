import { useLocalSearchParams } from "expo-router";

import { CarDetailScreen } from "../../src/features/cars/CarDetailScreen";
import { parseCarId } from "../../src/features/cars/ids";

export default function CarDetailRoute() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const raw = Array.isArray(params.id) ? params.id[0] : params.id;
  return <CarDetailScreen carId={parseCarId(raw)} />;
}
