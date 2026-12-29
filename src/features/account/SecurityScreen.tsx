import { useCallback, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BottomSheet } from "../../components/ui/BottomSheet";
import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { FormNotice, TextField } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";
import { startAccountOtp, verifyAccountOtp, type OtpChannel, type OtpChallenge } from "../auth/otp";
import { useAuthStore } from "../auth/store";

import { ACCOUNT_DELETE_ERROR, deleteOwnAccount, listOwnSessions, revokeOwnSession, SESSION_LOAD_ERROR, type OwnSession } from "./securityApi";

function formatWhen(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Zaman yok";
  }
  return date.toLocaleString("tr-TR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function SecurityScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const signOut = useAuthStore((state) => state.signOut);
  const [sessions, setSessions] = useState<OwnSession[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [channel, setChannel] = useState<OtpChannel>("email");
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [code, setCode] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const reload = useCallback(() => {
    const controller = new AbortController();
    listOwnSessions(controller.signal)
      .then((rows) => {
        setSessions(rows);
        setError(null);
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : SESSION_LOAD_ERROR));
    return () => controller.abort();
  }, []);

  useFocusEffect(
    useCallback(() => {
      return reload();
    }, [reload]),
  );

  async function closeSession(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await revokeOwnSession(id);
      setSessions((current) => current.filter((item) => item.id !== id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : SESSION_LOAD_ERROR);
    } finally {
      setBusyId(null);
    }
  }

  async function requestDeleteCode() {
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const next = await startAccountOtp("delete_account", channel);
      setChallenge(next);
      setCode("");
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : ACCOUNT_DELETE_ERROR);
    } finally {
      setDeleteBusy(false);
    }
  }

  async function confirmDelete() {
    if (!challenge) {
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setDeleteError("6 haneli doğrulama kodunu yaz.");
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const ticket = await verifyAccountOtp("delete_account", challenge.challengeId, code.trim());
      await deleteOwnAccount(ticket);
      setSheet(false);
      router.replace("/");
    } catch (caught) {
      setDeleteError(caught instanceof Error ? caught.message : ACCOUNT_DELETE_ERROR);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-3 px-4 pb-4 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace("/");
            }
          }}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Text className="font-heading text-2xl text-ink">Güvenlik</Text>
      </View>
      {error ? <Text className="px-4 pb-3 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={sessions}
        keyExtractor={(item) => item.id}
        estimatedItemSize={120}
        estimatedListSize={{ width, height: Math.max(height * 0.5, 280) }}
        ListHeaderComponent={
          <View className="gap-3 px-4 pb-3">
            <Text className="font-body text-sm leading-5 text-muted">
              Açık oturumların cihaz adıyla listelenir. Tanımadığın bir oturumu kapatabilirsin.
            </Text>
          </View>
        }
        ListEmptyComponent={<Text className="px-4 font-body text-base text-muted">Açık oturum görünmüyor.</Text>}
        ListFooterComponent={
          <View className="gap-3 px-4 py-4">
            <GlassCard>
              <View className="gap-3">
                <Text className="font-heading text-lg text-ink">Hesabı kapat</Text>
                <Text className="font-body text-sm leading-5 text-muted">
                  Hesabını ve verilerini kalıcı olarak silmek için doğrulama kodu gerekir. Bu işlem geri alınamaz.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSheet(true);
                    setChallenge(null);
                    setCode("");
                    setDeleteError(null);
                  }}
                  className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                >
                  <Text className="font-body-medium text-base text-urgency-stop">Hesabımı ve Verilerimi Kalıcı Olarak Sil</Text>
                </Pressable>
              </View>
            </GlassCard>
            <PremiumButton
              label="Bu cihazdan çıkış yap"
              onPress={() => {
                void signOut().then(() => router.replace("/"));
              }}
            />
          </View>
        }
        renderItem={({ item }) => (
          <View className="px-4 pb-3">
            <GlassCard>
              <View className="gap-3">
                <Text className="font-heading text-lg text-ink">{item.deviceLabel}</Text>
                <Text className="font-body text-sm text-muted">Son görülme: {formatWhen(item.lastSeenAt)}</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={busyId === item.id}
                  onPress={() => void closeSession(item.id)}
                  className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                >
                  <Text className="font-body-medium text-sm text-ink">{busyId === item.id ? "Kapatılıyor…" : "Oturumu kapat"}</Text>
                </Pressable>
              </View>
            </GlassCard>
          </View>
        )}
      />
      <BottomSheet
        visible={sheet}
        title="Hesabı kalıcı sil"
        onClose={() => {
          if (!deleteBusy) {
            setSheet(false);
          }
        }}
      >
        <View className="gap-4 px-4 pb-6">
          <Text className="font-body text-sm leading-5 text-muted">
            Profil, rezervasyon geçmişi ve yüklediğin belgeler silinir. Onay için e-posta veya SMS simülasyon kodu gerekir.
          </Text>
          <View className="flex-row gap-3">
            <Pressable
              accessibilityRole="button"
              onPress={() => setChannel("email")}
              className={`flex-1 items-center rounded-2xl border px-3 py-3 ${channel === "email" ? "border-secondary" : "border-slate-800"}`}
            >
              <Text className="font-body-medium text-sm text-ink">E-posta</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setChannel("sms")}
              className={`flex-1 items-center rounded-2xl border px-3 py-3 ${channel === "sms" ? "border-secondary" : "border-slate-800"}`}
            >
              <Text className="font-body-medium text-sm text-ink">SMS</Text>
            </Pressable>
          </View>
          {challenge ? (
            <>
              <Text className="font-body text-sm leading-5 text-muted">{challenge.message}</Text>
              <TextField label="Doğrulama kodu" value={code} onChangeText={setCode} placeholder="6 haneli kod" keyboardType="number-pad" maxLength={6} />
              {deleteError ? <FormNotice>{deleteError}</FormNotice> : null}
              <PremiumButton label={deleteBusy ? "Siliniyor…" : "Silmeyi onayla"} busy={deleteBusy} onPress={() => void confirmDelete()} />
            </>
          ) : (
            <>
              {deleteError ? <FormNotice>{deleteError}</FormNotice> : null}
              <PremiumButton label={deleteBusy ? "Kod hazırlanıyor…" : "Doğrulama kodu iste"} busy={deleteBusy} onPress={() => void requestDeleteCode()} />
            </>
          )}
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}
