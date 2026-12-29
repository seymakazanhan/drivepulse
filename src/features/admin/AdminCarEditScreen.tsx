import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PremiumButton } from "../../components/ui/PremiumButton";
import { FormNotice, TextField } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";
import { parseLicensePhotoDraft } from "../account/licensePhoto";
import { parseCarId } from "../cars/ids";
import { ChoiceRow } from "../listings/ChoiceRow";
import { LISTING_PHOTO_DENIED, LISTING_PHOTO_INVALID, LISTING_PHOTO_LIMIT } from "../listings/errors";
import { splitImageUrls } from "../listings/payload";
import { compressListingPhoto, LISTING_PHOTO_MAX } from "../listings/photos";
import { PhotoStrip } from "../listings/PhotoStrip";

import { fetchAdminCars, saveAdminCar } from "./api";
import { ADMIN_LOAD_ERROR, ADMIN_SAVE_ERROR } from "./errors";
import { adminHref } from "./path";
import { carDraftSchema, EMPTY_CAR, type CarDraft } from "./schema";

function readParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function AdminCarEditScreen() {
  const router = useRouter();
  const carId = parseCarId(readParam(useLocalSearchParams<{ id?: string | string[] }>().id));
  const [draft, setDraft] = useState<CarDraft>(EMPTY_CAR);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const photos = splitImageUrls(draft.imageUrls);

  useEffect(() => {
    if (!carId) {
      return;
    }
    const controller = new AbortController();
    fetchAdminCars(controller.signal)
      .then((rows) => {
        const found = rows.find((row) => row.id === carId);
        if (found) {
          const { id: _id, ownerId: _owner, listingStatus: _status, ...rest } = found;
          setDraft(rest);
        }
      })
      .catch(() => setError(ADMIN_LOAD_ERROR));
    return () => controller.abort();
  }, [carId]);

  function edit<K extends keyof CarDraft>(key: K, value: CarDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  function setPhotos(next: string[]) {
    edit("imageUrls", next.join("\n"));
    setPhotoError(null);
  }

  async function addPhoto(fromCamera: boolean) {
    if (photos.length >= LISTING_PHOTO_MAX) {
      setPhotoError(LISTING_PHOTO_LIMIT);
      return;
    }
    const permission = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPhotoError(LISTING_PHOTO_DENIED);
      return;
    }
    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 1, exif: false })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ImagePicker.MediaTypeOptions.Images,
          quality: 1,
          exif: false,
          allowsMultipleSelection: false,
        });
    if (result.canceled) {
      return;
    }
    const asset = result.assets[0];
    const parsed = parseLicensePhotoDraft({
      uri: asset?.uri,
      width: asset?.width,
      height: asset?.height,
      mimeType: asset?.mimeType ?? "image/jpeg",
      fileSize: asset?.fileSize,
    });
    if (!parsed) {
      setPhotoError(LISTING_PHOTO_INVALID);
      return;
    }
    setBusy(true);
    try {
      const uri = await compressListingPhoto(parsed);
      setPhotos([...photos, uri]);
    } catch (caught) {
      setPhotoError(caught instanceof Error ? caught.message : LISTING_PHOTO_INVALID);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    const parsed = carDraftSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? ADMIN_SAVE_ERROR);
      return;
    }
    setBusy(true);
    try {
      await saveAdminCar(parsed.data, carId ?? undefined);
      router.replace(adminHref("cars"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : ADMIN_SAVE_ERROR);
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
          onPress={() => router.replace(adminHref("cars"))}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Text className="font-heading text-2xl text-ink">{carId ? "Aracı düzenle" : "Araç ekle"}</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
        <View className="gap-4 px-4">
          <PhotoStrip
            urls={photos}
            busy={busy}
            error={photoError}
            onPickLibrary={() => void addPhoto(false)}
            onTakePhoto={() => void addPhoto(true)}
            onRemove={(index) => setPhotos(photos.filter((_, current) => current !== index))}
          />
          <TextField
            label="veya https görsel adresleri"
            value={photos.every((url) => url.startsWith("https://")) ? draft.imageUrls : ""}
            onChangeText={(value) => edit("imageUrls", value)}
            placeholder="Her satıra bir https adres"
          />
          <TextField label="Marka" value={draft.brand} onChangeText={(value) => edit("brand", value)} autoCapitalize="words" />
          <TextField label="Model" value={draft.model} onChangeText={(value) => edit("model", value)} autoCapitalize="words" />
          <TextField label="Yıl" value={String(draft.year)} onChangeText={(value) => edit("year", Number(value) || 0)} keyboardType="number-pad" />
          <ChoiceRow
            label="Kategori"
            value={draft.category}
            options={[
              { id: "economic", label: "Ekonomik" },
              { id: "suv", label: "SUV" },
              { id: "luxury", label: "Lüks" },
              { id: "electric", label: "Elektrikli" },
            ]}
            onChange={(value) => {
              edit("category", value);
              if (value === "electric") {
                edit("fuelType", "electric");
              } else if (draft.fuelType === "electric") {
                edit("fuelType", "gasoline");
              }
            }}
          />
          <TextField
            label="Günlük ücret (TL)"
            value={String(draft.dailyPrice)}
            onChangeText={(value) => edit("dailyPrice", Number(value) || 0)}
            keyboardType="number-pad"
          />
          {draft.category === "electric" ? null : (
            <ChoiceRow
              label="Yakıt"
              value={draft.fuelType === "electric" ? "gasoline" : draft.fuelType}
              options={[
                { id: "gasoline", label: "Benzin" },
                { id: "diesel", label: "Dizel" },
                { id: "hybrid", label: "Hibrit" },
              ]}
              onChange={(value) => edit("fuelType", value)}
            />
          )}
          <ChoiceRow
            label="Vites"
            value={draft.transmission}
            options={[
              { id: "automatic", label: "Otomatik" },
              { id: "manual", label: "Manuel" },
            ]}
            onChange={(value) => edit("transmission", value)}
          />
          <TextField
            label="Lastik basıncı (PSI)"
            value={String(draft.tirePressurePsi)}
            onChangeText={(value) => edit("tirePressurePsi", Number(value) || 0)}
            keyboardType="number-pad"
          />
          <TextField label="Motor" value={draft.engineType} onChangeText={(value) => edit("engineType", value)} />
          <TextField label="Beygir" value={String(draft.powerHp)} onChangeText={(value) => edit("powerHp", Number(value) || 0)} keyboardType="number-pad" />
          {draft.category === "electric" ? (
            <TextField label="Menzil (km)" value={draft.electricRange} onChangeText={(value) => edit("electricRange", value)} keyboardType="number-pad" />
          ) : (
            <TextField
              label="Tüketim (L/100 km)"
              value={draft.fuelConsumption}
              onChangeText={(value) => edit("fuelConsumption", value)}
              keyboardType="number-pad"
            />
          )}
          <TextField label="Koltuk" value={String(draft.seats)} onChangeText={(value) => edit("seats", Number(value) || 0)} keyboardType="number-pad" />
          <TextField
            label="Bagaj (litre)"
            value={String(draft.trunkLiters)}
            onChangeText={(value) => edit("trunkLiters", Number(value) || 0)}
            keyboardType="number-pad"
          />
          {error ? <FormNotice>{error}</FormNotice> : null}
          <PremiumButton label={busy ? "Kaydediliyor…" : "Kaydet"} busy={busy} onPress={() => void submit()} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
