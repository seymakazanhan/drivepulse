import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarRange, Car, Heart, History, IdCard, LifeBuoy, Lock, Scale, Shield } from "lucide-react-native";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { colors } from "../../theme/tokens";
import { fetchOwnRole } from "../admin/api";
import { adminHref } from "../admin/path";
import { isStaffRole } from "../admin/roles";

import { friendlyAuthError } from "./errors";
import { displayName } from "./api";
import { useAuthStore } from "./store";

export function AccountPanel() {
  const router = useRouter();
  const initialized = useAuthStore((state) => state.initialized);
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  const name = displayName(user);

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

  if (!initialized) {
    return (
      <GlassCard>
        <View className="gap-2">
          <View className="h-4 w-1/2 rounded-md bg-slate-800" />
          <View className="h-12 w-full rounded-2xl bg-slate-800" />
        </View>
      </GlassCard>
    );
  }

  async function logout() {
    setNotice(null);
    setBusy(true);
    try {
      await signOut();
    } catch (error) {
      setNotice(friendlyAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard>
      <View className="gap-4">
        {user ? (
          <View className="gap-1">
            <Text className="font-heading text-xl text-ink">Merhaba{name ? `, ${name}` : ""}</Text>
            <Text className="font-body text-sm text-muted">{user.email}</Text>
          </View>
        ) : (
          <View className="gap-1">
            <Text className="font-heading text-xl text-ink">Hesabınla devam et</Text>
            <Text className="font-body text-sm leading-5 text-muted">
              Rezervasyon ve AI Arıza Tercümanı giriş yapmadan açılmaz.
            </Text>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/support")}
          className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
        >
          <LifeBuoy color={colors.muted} size={18} strokeWidth={1.75} />
          <Text className="font-body-medium text-base text-ink">İletişim ve SSS</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/legal")}
          className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Scale color={colors.muted} size={18} strokeWidth={1.75} />
          <Text className="font-body-medium text-base text-ink">Ayarlar ve yasal metinler</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/favorites")}
          className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Heart color={colors.muted} size={18} strokeWidth={1.75} />
          <Text className="font-body-medium text-base text-ink">Favori Araçlarım</Text>
        </Pressable>

        {user ? (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/host")}
              className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Car color={colors.muted} size={18} strokeWidth={1.75} />
              <Text className="font-body-medium text-base text-ink">Araçlarını kiraya ver</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/profile")}
              className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
            >
              <IdCard color={colors.muted} size={18} strokeWidth={1.75} />
              <Text className="font-body-medium text-base text-ink">Profilim</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/identity")}
              className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
            >
              <IdCard color={colors.muted} size={18} strokeWidth={1.75} />
              <Text className="font-body-medium text-base text-ink">Kimlik ve ehliyet</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/security")}
              className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Lock color={colors.muted} size={18} strokeWidth={1.75} />
              <Text className="font-body-medium text-base text-ink">Güvenlik ve oturumlar</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/bookings")}
              className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
            >
              <CalendarRange color={colors.muted} size={18} strokeWidth={1.75} />
              <Text className="font-body-medium text-base text-ink">Rezervasyonlarım</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/diagnostics")}
              className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
            >
              <History color={colors.muted} size={18} strokeWidth={1.75} />
              <Text className="font-body-medium text-base text-ink">Teşhis geçmişi</Text>
            </Pressable>
            {admin ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push(adminHref())}
                className="flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-4 py-4"
              >
                <Shield color={colors.muted} size={18} strokeWidth={1.75} />
                <Text className="font-body-medium text-base text-ink">Yönetim</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}

        {user ? (
          <PremiumButton label={busy ? "Çıkış yapılıyor…" : "Çıkış yap"} busy={busy} onPress={() => void logout()} />
        ) : (
          <>
            <PremiumButton label="Giriş yap" onPress={() => router.push("/login")} />
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/register")}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Kayıt ol</Text>
            </Pressable>
          </>
        )}

        <View className="flex-row gap-2">
          {user ? null : (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/booking")}
              className="flex-1 items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-sm text-ink">Rezervasyon</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/ai-mechanic")}
            className="flex-1 items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="text-center font-body-medium text-sm text-ink">AI Arıza Tercümanı</Text>
          </Pressable>
        </View>

        {notice ? <Text className="font-body text-sm leading-5 text-urgency-stop">{notice}</Text> : null}
      </View>
    </GlassCard>
  );
}
