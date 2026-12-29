import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { FormNotice, TextField } from "../../components/ui/TextField";
import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { fieldMessages } from "../auth/schemas";
import { licenseLabel, licenseTone } from "../checkout/present";
import { verifyOwnLicense } from "../kps/api";
import { KpsBadge } from "../kps/KpsBadge";
import { isFriendlyKpsError } from "../kps/errors";
import { normalizeTcKimlik } from "../kps/tcKimlik";
import type { KpsStatus } from "../kps/service";
import type { JpegPayload } from "../vision/image";

import { compressLicensePhoto } from "./compressLicense";

import { fetchProfile, saveProfile } from "./api";
import {
  LICENSE_PHOTO_DENIED,
  LICENSE_PHOTO_INVALID,
  LICENSE_PHOTO_REQUIRED,
  PROFILE_LOAD_ERROR,
  PROFILE_SAVE_ERROR,
} from "./errors";
import { LicensePhotoField } from "./LicensePhotoField";
import { licensePhotoPreviewUri, parseLicenseJpeg, parseLicensePhotoDraft, type LicenseCaptureDraft } from "./licensePhoto";
import {
  createProfileSchema,
  formatLicenseDate,
  formatLicenseDateInput,
  localIsoDate,
  parseLicenseDate,
  type ProfileDetails,
} from "./profile";

const FIELDS = ["fullName", "phone", "tcKimlikNo", "licenseSerial", "licenseExpiresOn", "emergencyName", "emergencyPhone"] as const;

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (error instanceof Error && error.message && (isFriendlyKpsError(error.message) || error.message)) {
    return error.message;
  }
  return fallback;
}

function toneClass(tone: "safe" | "caution" | "stop"): string {
  if (tone === "safe") {
    return "text-urgency-safe";
  }
  if (tone === "caution") {
    return "text-urgency-caution";
  }
  return "text-urgency-stop";
}

export function ProfileScreen() {
  const router = useRouter();
  const todayIso = localIsoDate(new Date());
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [tcKimlikNo, setTcKimlikNo] = useState("");
  const [licenseSerial, setLicenseSerial] = useState("");
  const [licenseExpiresOn, setLicenseExpiresOn] = useState("");
  const [licenseStatus, setLicenseStatus] = useState<ProfileDetails["licenseStatus"]>("missing");
  const [kpsStatus, setKpsStatus] = useState<KpsStatus>("PENDING");
  const [kpsMessage, setKpsMessage] = useState<string | null>(null);
  const [savedSerial, setSavedSerial] = useState("");
  const [savedExpires, setSavedExpires] = useState("");
  const [savedPhotoUri, setSavedPhotoUri] = useState<string | null>(null);
  const [draft, setDraft] = useState<LicenseCaptureDraft | null>(null);
  const [draftUri, setDraftUri] = useState<string | null>(null);
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    fetchProfile(controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) {
          return;
        }
        setFullName(profile.fullName ?? "");
        setPhone(profile.phone ?? "");
        setTcKimlikNo(profile.tcKimlikNo ?? "");
        setLicenseSerial(profile.licenseSerial ?? "");
        setLicenseExpiresOn(profile.licenseExpiresOn ? formatLicenseDate(profile.licenseExpiresOn) : "");
        setLicenseStatus(profile.licenseStatus);
        setKpsStatus(profile.kpsVerificationStatus);
        setKpsMessage(null);
        setSavedSerial(profile.licenseSerial ?? "");
        setSavedExpires(profile.licenseExpiresOn ?? "");
        setSavedPhotoUri(profile.licensePhotoUri);
        setDraft(null);
        setDraftUri(null);
        setEmergencyName(profile.emergencyName ?? "");
        setEmergencyPhone(profile.emergencyPhone ?? "");
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setLoadError(messageOf(error, PROFILE_LOAD_ERROR));
        setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const typedIso = parseLicenseDate(licenseExpiresOn);
  const photoChanged = draft != null;
  const previewStatus = typedIso
    ? typedIso < todayIso
      ? "expired"
      : licenseStatus === "valid" && licenseSerial.trim() === savedSerial && typedIso === savedExpires && !photoChanged
        ? "valid"
        : "pending"
    : licenseStatus;
  const previewUri = draftUri ?? savedPhotoUri;

  function edit(set: (value: string) => void, value: string) {
    setSaved(false);
    setFormError(null);
    set(value);
  }

  function acceptDraft(next: LicenseCaptureDraft | null) {
    if (!next) {
      setErrors((current) => ({ ...current, licensePhoto: LICENSE_PHOTO_INVALID }));
      return;
    }
    setSaved(false);
    setFormError(null);
    setErrors((current) => ({ ...current, licensePhoto: "" }));
    setDraft(next);
    setDraftUri(next.uri);
  }

  async function pickFromLibrary() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setErrors((current) => ({ ...current, licensePhoto: LICENSE_PHOTO_DENIED }));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
      exif: false,
      allowsMultipleSelection: false,
    });
    if (result.canceled) {
      return;
    }
    const asset = result.assets[0];
    acceptDraft(
      parseLicensePhotoDraft({
        uri: asset?.uri,
        width: asset?.width,
        height: asset?.height,
        mimeType: asset?.mimeType,
        fileSize: asset?.fileSize,
      }),
    );
  }

  async function takePhoto() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setErrors((current) => ({ ...current, licensePhoto: LICENSE_PHOTO_DENIED }));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
      exif: false,
    });
    if (result.canceled) {
      return;
    }
    const asset = result.assets[0];
    acceptDraft(
      parseLicensePhotoDraft({
        uri: asset?.uri,
        width: asset?.width,
        height: asset?.height,
        mimeType: asset?.mimeType ?? "image/jpeg",
        fileSize: asset?.fileSize,
      }),
    );
  }

  async function submit() {
    setFormError(null);
    setSaved(false);
    const input = { fullName, phone, tcKimlikNo, licenseSerial, licenseExpiresOn, emergencyName, emergencyPhone };
    const parsed = createProfileSchema(todayIso).safeParse(input);
    if (!parsed.success) {
      setErrors(fieldMessages(parsed.error, [...FIELDS]));
      return;
    }
    if (!draft && !savedPhotoUri) {
      setErrors({ licensePhoto: LICENSE_PHOTO_REQUIRED });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      let jpeg: JpegPayload | null = null;
      if (draft) {
        jpeg = await compressLicensePhoto(draft);
        if (!parseLicenseJpeg(jpeg)) {
          throw new Error(LICENSE_PHOTO_INVALID);
        }
      }
      const profile = await saveProfile(input, todayIso, jpeg);
      const kps = await verifyOwnLicense();
      setFullName(profile.fullName ?? "");
      setPhone(profile.phone ?? "");
      setTcKimlikNo(profile.tcKimlikNo ?? "");
      setLicenseSerial(profile.licenseSerial ?? "");
      setLicenseExpiresOn(profile.licenseExpiresOn ? formatLicenseDate(profile.licenseExpiresOn) : "");
      setLicenseStatus(profile.licenseStatus);
      setKpsStatus(kps.status);
      setKpsMessage(kps.message);
      setSavedSerial(profile.licenseSerial ?? "");
      setSavedExpires(profile.licenseExpiresOn ?? "");
      setSavedPhotoUri(profile.licensePhotoUri ?? (jpeg ? licensePhotoPreviewUri(jpeg.base64) : savedPhotoUri));
      setDraft(null);
      setDraftUri(null);
      setEmergencyName(profile.emergencyName ?? "");
      setEmergencyPhone(profile.emergencyPhone ?? "");
      setSaved(true);
    } catch (error) {
      setFormError(messageOf(error, PROFILE_SAVE_ERROR));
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
              router.replace("/");
            }
          }}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Text className="font-heading text-2xl text-ink">Profil</Text>
      </View>
      {loading ? (
        <View className="gap-4 px-4">
          <View className="h-28 rounded-2xl bg-slate-800" />
          <View className="h-28 rounded-2xl bg-slate-800" />
          <View className="h-28 rounded-2xl bg-slate-800" />
        </View>
      ) : loadError ? (
        <View className="gap-4 px-4">
          <Text className="font-body text-base leading-6 text-muted">{loadError}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setAttempt((value) => value + 1)}
            className="items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <View className="gap-4 px-4">
            <Text className="font-body text-sm leading-5 text-muted">
              Ad, telefon, ehliyet ve acil durumda ulaşılacak kişi bu hesapta durur.
            </Text>
            <GlassCard>
              <View className="gap-4">
                <Text className="font-heading text-lg text-ink">Kişisel bilgiler</Text>
                <TextField
                  label="Ad soyad"
                  value={fullName}
                  onChangeText={(value) => edit(setFullName, value)}
                  error={errors.fullName}
                  placeholder="Adın ve soyadın"
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  maxLength={120}
                />
                <TextField
                  label="Telefon"
                  value={phone}
                  onChangeText={(value) => edit(setPhone, value)}
                  error={errors.phone}
                  placeholder="5xx xxx xx xx"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  maxLength={20}
                />
              </View>
            </GlassCard>
            <GlassCard>
              <View className="gap-4">
                <Text className="font-heading text-lg text-ink">Ehliyet</Text>
                <TextField
                  label="T.C. kimlik no"
                  value={tcKimlikNo}
                  onChangeText={(value) => edit(setTcKimlikNo, normalizeTcKimlik(value))}
                  error={errors.tcKimlikNo}
                  placeholder="11 haneli kimlik numarası"
                  keyboardType="number-pad"
                  maxLength={11}
                />
                <TextField
                  label="Ehliyet belge no (kart seri no)"
                  value={licenseSerial}
                  onChangeText={(value) => edit(setLicenseSerial, value)}
                  error={errors.licenseSerial}
                  placeholder="AA123456"
                  autoCapitalize="characters"
                  maxLength={12}
                />
                <TextField
                  label="Geçerlilik tarihi"
                  value={licenseExpiresOn}
                  onChangeText={(value) => edit(setLicenseExpiresOn, formatLicenseDateInput(value))}
                  error={errors.licenseExpiresOn}
                  placeholder="GG.AA.YYYY"
                  keyboardType="number-pad"
                  maxLength={10}
                />
                <LicensePhotoField
                  previewUri={previewUri}
                  error={errors.licensePhoto}
                  busy={busy}
                  onPickLibrary={() => void pickFromLibrary()}
                  onTakePhoto={() => void takePhoto()}
                />
                <Text className={`font-body-medium text-sm ${toneClass(licenseTone(previewStatus))}`}>{licenseLabel(previewStatus)}</Text>
                <KpsBadge status={kpsStatus} />
                {kpsMessage ? <Text className="font-body text-sm leading-5 text-muted">{kpsMessage}</Text> : null}
              </View>
            </GlassCard>
            <GlassCard>
              <View className="gap-4">
                <Text className="font-heading text-lg text-ink">Acil durum kişisi</Text>
                <TextField
                  label="Ad soyad"
                  value={emergencyName}
                  onChangeText={(value) => edit(setEmergencyName, value)}
                  error={errors.emergencyName}
                  placeholder="Ulaşılacak kişi"
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  maxLength={120}
                />
                <TextField
                  label="Telefon"
                  value={emergencyPhone}
                  onChangeText={(value) => edit(setEmergencyPhone, value)}
                  error={errors.emergencyPhone}
                  placeholder="5xx xxx xx xx"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  textContentType="telephoneNumber"
                  maxLength={20}
                />
              </View>
            </GlassCard>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/identity")}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Kimlik ve ehliyet belgelerini yükle</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/security")}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Güvenlik, oturumlar ve hesap silme</Text>
            </Pressable>
            {formError ? <FormNotice>{formError}</FormNotice> : null}
            {saved ? (
              <Text className="font-body text-sm leading-5 text-ink">
                {licenseStatus === "pending"
                  ? "Profilin güncellendi. Ehliyet fotoğrafın yönetici onayına düştü."
                  : "Profilin güncellendi."}
              </Text>
            ) : null}
            <PremiumButton label={busy ? "Kaydediliyor…" : "Profili kaydet"} busy={busy} onPress={() => void submit()} />
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
