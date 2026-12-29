import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";
import { licenseLabel } from "../checkout/present";
import { verifyLicenseForUser } from "../kps/api";
import { KpsBadge } from "../kps/KpsBadge";

import { fetchAdminLicenseReviews, fetchOwnRole, setLicenseStatus, type AdminLicenseReview } from "./api";
import { ADMIN_LICENSE_PHOTO, ADMIN_LOAD_ERROR } from "./errors";
import { adminHref } from "./path";
import { isSuperAdminRole } from "./roles";

export function AdminLicensesScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [rows, setRows] = useState<AdminLicenseReview[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [canWrite, setCanWrite] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnRole(controller.signal)
      .then((role) => {
        if (!controller.signal.aborted) {
          setCanWrite(isSuperAdminRole(role));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCanWrite(false);
        }
      });
    return () => controller.abort();
  }, []);

  const reload = useCallback(() => {
    const controller = new AbortController();
    fetchAdminLicenseReviews(controller.signal)
      .then((list) => {
        setRows(list);
        setError(null);
      })
      .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
    return () => controller.abort();
  }, []);

  useFocusEffect(
    useCallback(() => {
      return reload();
    }, [reload]),
  );

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-3 px-4 pb-4 pt-2">
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace(adminHref())}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Text className="font-heading text-2xl text-ink">Ehliyet onayı</Text>
      </View>
      {error ? <Text className="px-4 pb-3 font-body text-sm text-urgency-stop">{error}</Text> : null}
      <FlashList
        data={rows}
        keyExtractor={(item) => item.id}
        estimatedItemSize={360}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        ListEmptyComponent={<Text className="px-4 font-body text-base text-muted">İncelemede ehliyet yok.</Text>}
        renderItem={({ item }) => (
          <View className="px-4 pb-3">
            <GlassCard>
              <View className="gap-3">
                <Text className="font-heading text-lg text-ink">{item.fullName ?? "Adsız hesap"}</Text>
                <Text className="font-body text-sm text-muted">
                  {item.maskedBelge ?? item.licenseSerial ?? "Belge yok"} · {item.licenseExpiresOn ?? "Tarih yok"}
                </Text>
                <Text className="font-body text-sm text-muted">T.C. {item.maskedTc ?? "kimlik yok"}</Text>
                <Text className="font-body-medium text-sm text-urgency-caution">{licenseLabel(item.licenseStatus)}</Text>
                <KpsBadge status={item.kpsStatus} />
                <View className="h-48 items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-background">
                  {item.licensePhotoUri ? (
                    <Image
                      source={{ uri: item.licensePhotoUri }}
                      style={{ width: "100%", height: 192 }}
                      contentFit="contain"
                      cachePolicy="memory-disk"
                      recyclingKey={`${item.id}-front`}
                      accessibilityLabel={`${item.fullName ?? "Kullanıcı"} ehliyet ön yüzü`}
                    />
                  ) : (
                    <Text className="px-4 text-center font-body text-sm text-muted">Ehliyet fotoğrafı yok. Belge gelmeden onaylama.</Text>
                  )}
                </View>
                {item.licenseBackUri ? (
                  <View className="h-40 items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-background">
                    <Image
                      source={{ uri: item.licenseBackUri }}
                      style={{ width: "100%", height: 160 }}
                      contentFit="contain"
                      cachePolicy="memory-disk"
                      recyclingKey={`${item.id}-back`}
                      accessibilityLabel={`${item.fullName ?? "Kullanıcı"} ehliyet arka yüzü`}
                    />
                  </View>
                ) : null}
                {item.idPhotoUri ? (
                  <View className="h-40 items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-background">
                    <Image
                      source={{ uri: item.idPhotoUri }}
                      style={{ width: "100%", height: 160 }}
                      contentFit="contain"
                      cachePolicy="memory-disk"
                      recyclingKey={`${item.id}-id`}
                      accessibilityLabel={`${item.fullName ?? "Kullanıcı"} kimlik fotoğrafı`}
                    />
                  </View>
                ) : null}
                <Text className="font-body text-sm leading-5 text-muted">
                  Fotoğraftaki ad, belge numarası ve tarihi yazılan bilgilerle karşılaştır. KPS sonucu resmi kayıt yerine geçmez; test modunda yalnız biçim kontrolüdür.
                </Text>
                {canWrite ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void verifyLicenseForUser(item.id)
                          .then((result) => {
                            setRows((current) => current.map((row) => (row.id === item.id ? { ...row, kpsStatus: result.status } : row)));
                            setError(null);
                          })
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
                      }}
                      className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                    >
                      <Text className="font-body-medium text-base text-ink">KPS ile Tekrar Doğrula</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={!item.licensePhotoUri}
                      onPress={() => {
                        if (!item.licensePhotoUri) {
                          setError(ADMIN_LICENSE_PHOTO);
                          return;
                        }
                        void setLicenseStatus(item.id, "valid")
                          .then(() => setRows((current) => current.filter((row) => row.id !== item.id)))
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
                      }}
                      className={`items-center rounded-2xl px-4 py-3 ${item.licensePhotoUri ? "bg-accent hover:bg-accentHover" : "bg-slate-800"}`}
                    >
                      <Text className={`font-heading-semibold text-base ${item.licensePhotoUri ? "text-onAccent" : "text-muted"}`}>Geçerli say</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        void setLicenseStatus(item.id, "missing")
                          .then(() => setRows((current) => current.filter((row) => row.id !== item.id)))
                          .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : ADMIN_LOAD_ERROR));
                      }}
                      className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                    >
                      <Text className="font-body-medium text-base text-ink">Eksik bilgiye al</Text>
                    </Pressable>
                  </>
                ) : (
                  <Text className="font-body text-sm leading-5 text-muted">Bu kayıtları görüntüleyebilirsin. Onay süper yöneticidedir.</Text>
                )}
              </View>
            </GlassCard>
          </View>
        )}
      />
    </SafeAreaView>
  );
}
