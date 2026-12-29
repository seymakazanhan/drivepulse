import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { Camera, ChevronLeft, ImagePlus } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { FormNotice } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";

import { compressLicensePhoto } from "./compressLicense";
import { LICENSE_PHOTO_DENIED, LICENSE_PHOTO_INVALID } from "./errors";
import { fetchIdentityPreviews, IDENTITY_LOAD_ERROR, IDENTITY_SAVE_ERROR, saveIdentityDocument, type IdentityKind } from "./identityApi";
import { parseLicenseJpeg, parseLicensePhotoDraft, type LicenseCaptureDraft } from "./licensePhoto";

const SLOTS: { kind: IdentityKind; title: string; detail: string }[] = [
  { kind: "license_front", title: "Ehliyet ön yüz", detail: "Ad, fotoğraf ve belge numarası net görünsün." },
  { kind: "license_back", title: "Ehliyet arka yüz", detail: "Arka yüzdeki barkod ve tarihler okunaklı olsun." },
  { kind: "id_photo", title: "Kimlik fotoğrafı", detail: "T.C. kimlik kartının ön yüzünü yükle." },
];

export function IdentityScreen() {
  const router = useRouter();
  const [previews, setPreviews] = useState<Partial<Record<IdentityKind, string>>>({});
  const [drafts, setDrafts] = useState<Partial<Record<IdentityKind, LicenseCaptureDraft>>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const reload = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchIdentityPreviews(undefined, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setPreviews(next);
          setError(null);
          setLoading(false);
        }
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setError(caught instanceof Error ? caught.message : IDENTITY_LOAD_ERROR);
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, []);

  useFocusEffect(
    useCallback(() => {
      return reload();
    }, [reload]),
  );

  async function pick(kind: IdentityKind, camera: boolean) {
    const permission = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(LICENSE_PHOTO_DENIED);
      return;
    }
    const result = camera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    const asset = result.canceled ? null : result.assets[0];
    const draft = parseLicensePhotoDraft({
      uri: asset?.uri,
      width: asset?.width,
      height: asset?.height,
      mimeType: asset?.mimeType ?? "image/jpeg",
      fileSize: asset?.fileSize,
    });
    if (!draft) {
      setError(LICENSE_PHOTO_INVALID);
      return;
    }
    setSaved(false);
    setError(null);
    setDrafts((current) => ({ ...current, [kind]: draft }));
    setPreviews((current) => ({ ...current, [kind]: draft.uri }));
  }

  async function submit() {
    const pending = SLOTS.filter((slot) => drafts[slot.kind]);
    if (pending.length === 0) {
      setError("Kaydetmek için en az bir belge seç.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      for (const slot of pending) {
        const draft = drafts[slot.kind];
        if (!draft) {
          continue;
        }
        const jpeg = await compressLicensePhoto(draft);
        if (!parseLicenseJpeg(jpeg)) {
          throw new Error(LICENSE_PHOTO_INVALID);
        }
        await saveIdentityDocument(slot.kind, jpeg);
      }
      const next = await fetchIdentityPreviews();
      setPreviews(next);
      setDrafts({});
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : IDENTITY_SAVE_ERROR);
    } finally {
      setBusy(false);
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
              router.replace("/profile");
            }
          }}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Text className="font-heading text-2xl text-ink">Kimlik ve ehliyet</Text>
      </View>
      {loading ? (
        <View className="gap-4 px-4">
          <View className="h-40 rounded-2xl bg-slate-800" />
          <View className="h-40 rounded-2xl bg-slate-800" />
          <View className="h-40 rounded-2xl bg-slate-800" />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <View className="gap-4 px-4">
            <Text className="font-body text-sm leading-5 text-muted">
              Belgeler herkese açık adreste durmaz. Yalnız sen ve yönetici, korumalı uç üzerinden görebilir.
            </Text>
            {SLOTS.map((slot) => (
              <GlassCard key={slot.kind}>
                <View className="gap-3">
                  <Text className="font-heading text-lg text-ink">{slot.title}</Text>
                  <Text className="font-body text-sm leading-5 text-muted">{slot.detail}</Text>
                  <View className="h-44 items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-background">
                    {previews[slot.kind] ? (
                      <Image
                        source={{ uri: previews[slot.kind] }}
                        style={{ width: "100%", height: 176 }}
                        contentFit="contain"
                        cachePolicy="memory-disk"
                        accessibilityLabel={slot.title}
                      />
                    ) : (
                      <Text className="px-4 text-center font-body text-sm text-muted">Henüz yüklenmedi.</Text>
                    )}
                  </View>
                  <View className="flex-row gap-3">
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void pick(slot.kind, false)}
                      className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-3 py-3"
                    >
                      <ImagePlus color={colors.ink} size={18} strokeWidth={1.75} />
                      <Text className="font-body-medium text-sm text-ink">Galeriden seç</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void pick(slot.kind, true)}
                      className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-3 py-3"
                    >
                      <Camera color={colors.ink} size={18} strokeWidth={1.75} />
                      <Text className="font-body-medium text-sm text-ink">Fotoğraf çek</Text>
                    </Pressable>
                  </View>
                </View>
              </GlassCard>
            ))}
            {error ? <FormNotice>{error}</FormNotice> : null}
            {saved ? <Text className="font-body text-sm leading-5 text-ink">Belgelerin korumalı alana kaydedildi.</Text> : null}
            <PremiumButton label={busy ? "Kaydediliyor…" : "Belgeleri kaydet"} busy={busy} onPress={() => void submit()} />
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
