import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PremiumButton } from "../../components/ui/PremiumButton";
import { FormNotice } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";
import { carDraftSchema, EMPTY_CAR, type CarDraft } from "../admin/schema";
import { parseCarId } from "../cars/ids";

import { fetchOwnListing, saveOwnListing } from "./api";
import { LISTING_LOAD_ERROR, LISTING_PHOTO_INVALID, LISTING_SAVE_ERROR } from "./errors";
import { ListingFormFields, nextCarDraft } from "./ListingFormFields";
import { splitImageUrls } from "./payload";
import { pickListingPhotos } from "./pickPhotos";
import { LISTING_PHOTO_MAX } from "./photos";
import { PhotoStrip } from "./PhotoStrip";

function readParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function HostCarEditScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[]; copyFrom?: string | string[] }>();
  const carId = parseCarId(readParam(params.id));
  const copyFrom = parseCarId(readParam(params.copyFrom));
  const [draft, setDraft] = useState<CarDraft>(EMPTY_CAR);
  const [error, setError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const photos = splitImageUrls(draft.imageUrls);
  const creating = !carId;

  useEffect(() => {
    const sourceId = carId ?? copyFrom;
    if (!sourceId) {
      return;
    }
    const controller = new AbortController();
    fetchOwnListing(sourceId, controller.signal)
      .then((found) => {
        if (found) {
          const { id: _id, listingStatus: _status, listingNote: _note, ...rest } = found;
          setDraft(copyFrom && !carId ? { ...rest, imageUrls: rest.imageUrls } : rest);
          if (copyFrom && !carId) {
            setNotice("İlan kopyalandı. Değişen bilgileri güncelleyip onaya gönder.");
          }
        }
      })
      .catch(() => setError(LISTING_LOAD_ERROR));
    return () => controller.abort();
  }, [carId, copyFrom]);

  function edit<K extends keyof CarDraft>(key: K, value: CarDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError(null);
  }

  function setPhotos(next: string[]) {
    edit("imageUrls", next.join("\n"));
    setPhotoError(null);
  }

  async function addPhoto(fromCamera: boolean) {
    setBusy(true);
    try {
      const added = await pickListingPhotos(fromCamera, LISTING_PHOTO_MAX - photos.length);
      if (added.length) {
        setPhotos([...photos, ...added]);
      }
    } catch (caught) {
      setPhotoError(caught instanceof Error ? caught.message : LISTING_PHOTO_INVALID);
    } finally {
      setBusy(false);
    }
  }

  async function submit(addAnother: boolean) {
    const parsed = carDraftSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? LISTING_SAVE_ERROR);
      return;
    }
    setBusy(true);
    try {
      await saveOwnListing(parsed.data, carId ?? undefined);
      if (addAnother && creating) {
        setDraft(nextCarDraft(parsed.data));
        setNotice("İlan onaya gitti. Sıradaki aracı ekleyebilirsin; kategori ve ücret aynı kaldı.");
        setError(null);
        setPhotoError(null);
        return;
      }
      router.replace("/host");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : LISTING_SAVE_ERROR);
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
          onPress={() => router.replace("/host")}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Text className="font-heading text-2xl text-ink">{carId ? "İlanı düzenle" : copyFrom ? "İlanı kopyala" : "Araç ekle"}</Text>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
        <View className="gap-4 px-4">
          <Text className="font-body text-sm leading-5 text-muted">
            Kaydettiğin ilan yönetici onayına gider. Galeride birden fazla araç varsa toplu eklemeyi kullan.
          </Text>
          {creating ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/host/bulk")}
              className="items-center rounded-2xl border border-slate-800 px-4 py-3"
            >
              <Text className="font-body-medium text-base text-ink">Toplu araç ekle</Text>
            </Pressable>
          ) : null}
          {notice ? <Text className="font-body text-sm leading-5 text-muted">{notice}</Text> : null}
          <PhotoStrip
            urls={photos}
            busy={busy}
            error={photoError}
            onPickLibrary={() => void addPhoto(false)}
            onTakePhoto={() => void addPhoto(true)}
            onRemove={(index) => setPhotos(photos.filter((_, current) => current !== index))}
          />
          <ListingFormFields draft={draft} onEdit={edit} />
          {error ? <FormNotice>{error}</FormNotice> : null}
          <PremiumButton label={busy ? "Gönderiliyor…" : "Onaya gönder"} busy={busy} onPress={() => void submit(false)} />
          {creating ? (
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void submit(true)}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Kaydet ve yenisini ekle</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
