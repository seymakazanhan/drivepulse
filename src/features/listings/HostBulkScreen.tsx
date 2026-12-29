import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, useWindowDimensions, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { FormNotice } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";
import { formatDailyPrice } from "../cars/labels";
import { carDraftSchema, type CarDraft } from "../admin/schema";

import { saveOwnListings } from "./api";
import { BULK_CSV_SAMPLE, BULK_LISTING_MAX, bulkRowReady, parseBulkCsv, type BulkDraftRow } from "./csv";
import {
  LISTING_BULK_EMPTY,
  LISTING_BULK_PHOTOS,
  LISTING_PHOTO_INVALID,
  LISTING_SAVE_ERROR,
} from "./errors";
import { ListingFormFields } from "./ListingFormFields";
import { splitImageUrls } from "./payload";
import { pickListingPhotos } from "./pickPhotos";
import { LISTING_PHOTO_MAX } from "./photos";
import { PhotoStrip } from "./PhotoStrip";

export function HostBulkScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const [csvText, setCsvText] = useState("");
  const [csvFocused, setCsvFocused] = useState(false);
  const [rows, setRows] = useState<BulkDraftRow[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const readyCount = useMemo(() => rows.filter(bulkRowReady).length, [rows]);

  function loadCsv(text: string) {
    const parsed = parseBulkCsv(text);
    setCsvText(text);
    setRows(parsed.rows);
    setError(parsed.error);
    setNotice(parsed.rows.length ? `${parsed.rows.length} araç okundu. Her satıra fotoğraf ekle.` : null);
    setOpenKey(parsed.rows[0]?.key ?? null);
  }

  function pickCsvFile() {
    if (typeof document === "undefined") {
      setError("Bu cihazda dosya seçmek yerine listeyi aşağıya yapıştır.");
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".csv,text/csv,text/plain";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        return;
      }
      void file.text().then(loadCsv).catch(() => setError("CSV dosyası okunamadı. Listeyi yapıştırıp yeniden dene."));
    };
    input.click();
  }

  function downloadSample() {
    if (typeof document === "undefined") {
      setCsvText(BULK_CSV_SAMPLE);
      setNotice("Örnek liste kutuya yazıldı. Kendi satırlarınla değiştir.");
      return;
    }
    const blob = new Blob([BULK_CSV_SAMPLE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "drivepulse-galeri-ornek.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function updateRow(key: string, patch: Partial<BulkDraftRow> | ((row: BulkDraftRow) => BulkDraftRow)) {
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) {
          return row;
        }
        return typeof patch === "function" ? patch(row) : { ...row, ...patch };
      }),
    );
    setError(null);
  }

  async function addPhotos(key: string, fromCamera: boolean) {
    const row = rows.find((item) => item.key === key);
    if (!row) {
      return;
    }
    const photos = splitImageUrls(row.draft.imageUrls);
    setBusy(true);
    try {
      const added = await pickListingPhotos(fromCamera, LISTING_PHOTO_MAX - photos.length);
      if (added.length) {
        updateRow(key, (current) => ({
          ...current,
          draft: { ...current.draft, imageUrls: [...photos, ...added].join("\n") },
        }));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : LISTING_PHOTO_INVALID);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (rows.length === 0) {
      setError(LISTING_BULK_EMPTY);
      return;
    }
    if (rows.some((row) => row.error)) {
      setError("Eksik satırları düzeltmeden toplu gönderemezsin.");
      return;
    }
    if (rows.some((row) => splitImageUrls(row.draft.imageUrls).length < 1)) {
      setError(LISTING_BULK_PHOTOS);
      return;
    }
    if (readyCount !== rows.length) {
      setError(LISTING_BULK_PHOTOS);
      return;
    }
    setBusy(true);
    try {
      const saved = await saveOwnListings(rows.map((row) => row.draft));
      setNotice(`${saved} araç onaya gönderildi.`);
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
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">Toplu araç ekle</Text>
          <Text className="font-body text-sm text-muted">Galeri listesini yükle, fotoğrafları ekle, hepsini onaya gönder</Text>
        </View>
      </View>
      <FlashList
        data={rows}
        keyExtractor={(item) => item.key}
        estimatedItemSize={openKey ? 520 : 180}
        estimatedListSize={{ width, height: Math.max(height * 0.6, 320) }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View className="gap-4 px-4 pb-4">
            <Text className="font-body text-sm leading-5 text-muted">
              Excel’den CSV olarak kaydet. En fazla {BULK_LISTING_MAX} araç. Fotoğraflar listeden sonra eklenir; onaylanmadan vitrinde görünmez.
            </Text>
            <View className="flex-row gap-3">
              <Pressable
                accessibilityRole="button"
                onPress={pickCsvFile}
                className="flex-1 items-center rounded-2xl border border-slate-800 px-3 py-3"
              >
                <Text className="font-body-medium text-sm text-ink">CSV seç</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={downloadSample}
                className="flex-1 items-center rounded-2xl border border-slate-800 px-3 py-3"
              >
                <Text className="font-body-medium text-sm text-ink">Örnek liste</Text>
              </Pressable>
            </View>
            <View className="gap-2">
              <Text className="font-body-medium text-sm text-ink">Listeyi yapıştır</Text>
              <TextInput
                value={csvText}
                onChangeText={setCsvText}
                placeholder={BULK_CSV_SAMPLE}
                placeholderTextColor={colors.muted}
                multiline
                textAlignVertical="top"
                accessibilityLabel="Galeri CSV listesi"
                onFocus={() => setCsvFocused(true)}
                onBlur={() => setCsvFocused(false)}
                className={`min-h-32 rounded-xl border bg-input px-4 py-4 font-body text-sm text-ink focus:border-secondary focus-within:border-secondary ${csvFocused ? "border-secondary" : "border-inputBorder"}`}
                style={{ color: colors.ink, minHeight: 128 }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => loadCsv(csvText)}
              className="items-center rounded-2xl border border-slate-800 px-4 py-3"
            >
              <Text className="font-body-medium text-base text-ink">Listeyi oku</Text>
            </Pressable>
            {notice ? <Text className="font-body text-sm leading-5 text-muted">{notice}</Text> : null}
            {error ? <FormNotice>{error}</FormNotice> : null}
            {rows.length > 0 ? (
              <Text className="font-body text-sm text-muted">
                {readyCount} / {rows.length} araç fotoğraf ve bilgi olarak hazır
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const photos = splitImageUrls(item.draft.imageUrls);
          const open = openKey === item.key;
          return (
            <View className="px-4 pb-3">
              <GlassCard>
                <View className="gap-3">
                  <Pressable accessibilityRole="button" onPress={() => setOpenKey(open ? null : item.key)}>
                    <Text className="font-heading text-lg text-ink">
                      {item.draft.brand || "Marka yok"} {item.draft.model}
                    </Text>
                    <Text className="font-body text-sm text-muted">
                      Satır {item.line} · {item.draft.year} · {formatDailyPrice(item.draft.dailyPrice || 0)}
                    </Text>
                  </Pressable>
                  {item.error ? <Text className="font-body text-sm text-urgency-stop">{item.error}</Text> : null}
                  <Text className={`font-body text-sm ${photos.length ? "text-urgency-safe" : "text-urgency-caution"}`}>
                    {photos.length ? `${photos.length} fotoğraf` : "Fotoğraf bekleniyor"}
                  </Text>
                  {open ? (
                    <View className="gap-4">
                      <PhotoStrip
                        urls={photos}
                        busy={busy}
                        onPickLibrary={() => void addPhotos(item.key, false)}
                        onTakePhoto={() => void addPhotos(item.key, true)}
                        onRemove={(index) =>
                          updateRow(item.key, (current) => ({
                            ...current,
                            draft: { ...current.draft, imageUrls: photos.filter((_, photoIndex) => photoIndex !== index).join("\n") },
                          }))
                        }
                      />
                      <ListingFormFields
                        draft={item.draft}
                        onEdit={(key, value) =>
                          updateRow(item.key, (current) => {
                            const draft = { ...current.draft, [key]: value } as CarDraft;
                            const parsed = carDraftSchema.safeParse({
                              ...draft,
                              imageUrls: draft.imageUrls || "data:image/jpeg;base64,placeholder",
                            });
                            const fieldError = parsed.success
                              ? null
                              : (parsed.error.issues.find((issue) => issue.path[0] !== "imageUrls")?.message ?? "Satırdaki araç bilgisi eksik.");
                            return { ...current, draft, error: fieldError };
                          })
                        }
                      />
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setOpenKey(item.key)}
                      className="items-center rounded-2xl border border-slate-800 px-4 py-3"
                    >
                      <Text className="font-body-medium text-base text-ink">Fotoğraf ekle ve düzelt</Text>
                    </Pressable>
                  )}
                </View>
              </GlassCard>
            </View>
          );
        }}
        ListFooterComponent={
          rows.length > 0 ? (
            <View className="px-4 pb-6">
              <PremiumButton
                label={busy ? "Gönderiliyor…" : `${rows.length} aracı onaya gönder`}
                busy={busy}
                onPress={() => void submit()}
              />
            </View>
          ) : (
            <View className="h-6" />
          )
        }
      />
    </SafeAreaView>
  );
}
