import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { BottomSheet } from "../../components/ui/BottomSheet";
import { SupabaseConfigError } from "../../services/supabase";
import { fetchOwnRole } from "../admin/api";
import { adminHref } from "../admin/path";
import { isStaffRole } from "../admin/roles";
import { AccountPanel } from "../auth/AccountPanel";
import { displayName } from "../auth/api";
import { useAuthStore } from "../auth/store";

import { fetchBusyCarIds } from "../rental/availability";
import { tripInstant } from "../rental/window";

import { fetchCarCatalog } from "./api";
import { CarCard } from "./CarCard";
import { CarSkeleton } from "./CarSkeleton";
import { CategoryPills } from "./CategoryPills";
import {
  PRICE_CEILING,
  PRICE_FLOOR,
  SEARCH_DEBOUNCE_MS,
  filterCars,
  hasDetailFilters,
  type CategoryFilter,
} from "./filter";
import { FilterSheet, type TripFilter } from "./FilterSheet";
import { HomeHeader } from "./HomeHeader";
import { SearchBar } from "./SearchBar";
import type { CarSummary } from "./types";
import { useDebouncedValue } from "./useDebouncedValue";

type LoadState = { status: "loading" } | { status: "ready" } | { status: "error"; message: string };

export function HomeScreen() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const name = displayName(user);
  const hour = useMemo(() => new Date().getHours(), []);
  const { width, height } = useWindowDimensions();
  const [cars, setCars] = useState<CarSummary[]>([]);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const [trip, setTrip] = useState<TripFilter>({
    minPrice: PRICE_FLOOR,
    maxPrice: PRICE_CEILING,
    transmission: "all",
    fuel: "all",
    pickupStation: "all",
    returnStation: "all",
    pickupDate: "",
    dropoffDate: "",
    pickupTime: "10:00",
    dropoffTime: "10:00",
  });
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const [tripHint, setTripHint] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [admin, setAdmin] = useState(false);

  const visible = useMemo(
    () =>
      filterCars(cars, {
        category,
        query: debouncedQuery,
        minPrice: trip.minPrice,
        maxPrice: trip.maxPrice,
        transmission: trip.transmission,
        fuel: trip.fuel,
        pickupStation: trip.pickupStation,
        returnStation: trip.returnStation,
        busyIds,
      }),
    [busyIds, cars, category, debouncedQuery, trip],
  );

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const openCar = useCallback((id: string) => {
    router.push({ pathname: "/car/[id]", params: { id } });
  }, [router]);

  const openAccount = useCallback(() => setAccountOpen(true), []);
  const openMechanic = useCallback(() => router.push("/ai-mechanic"), [router]);
  const openSupport = useCallback(() => router.push("/support"), [router]);
  const openAdmin = useCallback(() => router.push(adminHref()), [router]);

  useEffect(() => {
    if (!user) {
      setAdmin(false);
      return;
    }
    const controller = new AbortController();
    fetchOwnRole(controller.signal)
      .then((role) => {
        if (!controller.signal.aborted) {
          setAdmin(isStaffRole(role));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAdmin(false);
        }
      });
    return () => controller.abort();
  }, [user]);

  useFocusEffect(
    useCallback(() => {
      setAttempt((value) => value + 1);
      return () => {
        setFiltersOpen(false);
        setAccountOpen(false);
      };
    }, []),
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoad((current) => (current.status === "ready" ? current : { status: "loading" }));

    fetchCarCatalog(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) {
          setCars(rows);
          setLoad({ status: "ready" });
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          error instanceof SupabaseConfigError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Araç listesi şu an alınamadı. Bağlantını kontrol edip yeniden dene.";
        setCars([]);
        setLoad({ status: "error", message });
      });

    return () => controller.abort();
  }, [attempt]);

  const renderCar = useCallback(
    ({ item }: { item: CarSummary }) => {
      return (
        <View className="px-4 pb-2">
          <CarCard car={item} onOpen={openCar} />
        </View>
      );
    },
    [openCar],
  );

  useEffect(() => {
    const start = tripInstant(trip.pickupDate, trip.pickupTime);
    const end = tripInstant(trip.dropoffDate, trip.dropoffTime);
    if (!trip.pickupDate && !trip.dropoffDate) {
      setBusyIds(new Set());
      setTripHint("");
      return;
    }
    if (!start || !end || end.getTime() <= start.getTime()) {
      setBusyIds(new Set());
      setTripHint("Tarih ve saati YYYY-AA-GG biçiminde, iade alıştan sonra olacak şekilde yaz.");
      return;
    }
    const controller = new AbortController();
    fetchBusyCarIds(start.toISOString(), end.toISOString(), controller.signal)
      .then((ids) => {
        if (!controller.signal.aborted) {
          setBusyIds(new Set(ids));
          setTripHint("");
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
          return;
        }
        setBusyIds(new Set());
        setTripHint("Uygunluk şu an kontrol edilemedi. Liste tarih filtresi olmadan duruyor.");
      });
    return () => controller.abort();
  }, [trip.dropoffDate, trip.dropoffTime, trip.pickupDate, trip.pickupTime]);

  function clearBrowse() {
    setQuery("");
    setCategory("all");
    setTrip({
      minPrice: PRICE_FLOOR,
      maxPrice: PRICE_CEILING,
      transmission: "all",
      fuel: "all",
      pickupStation: "all",
      returnStation: "all",
      pickupDate: "",
      dropoffDate: "",
      pickupTime: "10:00",
      dropoffTime: "10:00",
    });
  }

  const searching = query !== debouncedQuery;
  const detailActive =
    hasDetailFilters(trip) || trip.pickupDate.length > 0 || trip.dropoffDate.length > 0;
  const status =
    load.status === "loading"
      ? "Filo yükleniyor"
      : searching
        ? "Aranıyor…"
        : load.status === "ready"
          ? `${visible.length} araç`
          : "Liste alınamadı";

  let body: ReactNode;
  if (load.status === "loading") {
    body = (
      <View className="gap-2 px-4">
        <CarSkeleton />
        <CarSkeleton />
      </View>
    );
  } else if (load.status === "error") {
    body = (
      <View className="gap-4 px-4">
        <Text className="font-body text-base leading-6 text-muted">{load.message}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={reload}
          className="items-center rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
        </Pressable>
      </View>
    );
  } else {
    body = (
      <FlashList
        data={visible}
        keyExtractor={(item) => item.id}
        renderItem={renderCar}
        estimatedItemSize={300}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        keyboardDismissMode="on-drag"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
        ListEmptyComponent={
          <View className="gap-4 px-4">
            <Text className="font-body text-base leading-6 text-muted">
              {cars.length === 0
                ? "Filoda gösterilecek araç yok."
                : "Bu seçime uyan araç yok. Filtreyi temizleyip yeniden bak."}
            </Text>
            {cars.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={clearBrowse}
                className="items-center rounded-2xl border border-slate-800 px-4 py-4"
              >
                <Text className="font-body-medium text-base text-ink">Filtreyi temizle</Text>
              </Pressable>
            ) : null}
          </View>
        }
      />
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <HomeHeader
        name={name}
        hour={hour}
        onOpenAccount={openAccount}
        onOpenMechanic={openMechanic}
        onOpenSupport={openSupport}
        onOpenAdmin={admin ? openAdmin : undefined}
      />
      <View className="gap-4 py-4">
        <SearchBar
          value={query}
          filtersActive={detailActive}
          onChangeText={setQuery}
          onOpenFilters={() => setFiltersOpen(true)}
        />
        <CategoryPills selected={category} onSelect={setCategory} />
      </View>
      <Text className="px-4 pb-2 font-body text-sm text-muted">{status}</Text>
      {tripHint ? <Text className="px-4 pb-2 font-body text-sm leading-5 text-muted">{tripHint}</Text> : null}
      <View className="min-h-0 flex-1">{body}</View>
      <FilterSheet visible={filtersOpen} draft={trip} onClose={() => setFiltersOpen(false)} onChange={setTrip} />
      <BottomSheet visible={accountOpen} title="Hesap" onClose={() => setAccountOpen(false)}>
        <AccountPanel />
      </BottomSheet>
    </SafeAreaView>
  );
}
