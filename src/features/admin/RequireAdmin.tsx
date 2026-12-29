import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { GlassCard } from "../../components/ui/GlassCard";
import { RequireAuth } from "../auth/RequireAuth";

import { fetchOwnRole } from "./api";
import { ADMIN_DENIED, ADMIN_LOAD_ERROR } from "./errors";
import { isAdminPanelSlug } from "./path";
import { isStaffRole, isSuperAdminRole } from "./roles";

export function RequireAdmin({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AdminSlugGate>
        <AdminGate allow="staff">{children}</AdminGate>
      </AdminSlugGate>
    </RequireAuth>
  );
}

export function RequireSuperAdmin({ children }: { children: ReactNode }) {
  return (
    <RequireAuth>
      <AdminSlugGate>
        <AdminGate allow="super">{children}</AdminGate>
      </AdminSlugGate>
    </RequireAuth>
  );
}

function AdminSlugGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ panel?: string }>();
  if (!isAdminPanelSlug(params.panel)) {
    return (
      <View className="flex-1 justify-center bg-background px-4">
        <GlassCard>
          <View className="gap-4">
            <Text className="font-body text-base leading-6 text-muted">Bu sayfa bulunamadı. Ana sayfadan devam edebilirsin.</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace("/")}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Ana sayfaya dön</Text>
            </Pressable>
          </View>
        </GlassCard>
      </View>
    );
  }
  return children;
}

function AdminGate({ children, allow }: { children: ReactNode; allow: "staff" | "super" }) {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "ok" | "denied" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnRole(controller.signal)
      .then((role) => {
        if (!controller.signal.aborted) {
          const allowed = allow === "super" ? isSuperAdminRole(role) : isStaffRole(role);
          setState(allowed ? "ok" : "denied");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setState("error");
        }
      });
    return () => controller.abort();
  }, [allow]);

  if (state === "loading") {
    return (
      <View className="flex-1 justify-center bg-background px-4">
        <View className="h-12 rounded-2xl bg-slate-800" />
      </View>
    );
  }

  if (state !== "ok") {
    return (
      <View className="flex-1 justify-center bg-background px-4">
        <GlassCard>
          <View className="gap-4">
            <Text className="font-body text-base leading-6 text-muted">{state === "denied" ? ADMIN_DENIED : ADMIN_LOAD_ERROR}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace("/")}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Ana sayfaya dön</Text>
            </Pressable>
          </View>
        </GlassCard>
      </View>
    );
  }

  return children;
}
