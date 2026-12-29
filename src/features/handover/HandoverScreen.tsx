import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { TextField } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";
import { RequireAuth } from "../auth/RequireAuth";
import { parseCarId } from "../cars/ids";
import { pickListingPhotos } from "../listings/pickPhotos";

import { fetchHandoverReports, jpegPayload, saveHandover, HANDOVER_PHOTO_ERROR, HANDOVER_SAVE_ERROR, type HandoverReport } from "./api";

function readParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function stamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short" }).format(date);
}

export function HandoverScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ bookingId?: string | string[] }>();
  const bookingId = parseCarId(readParam(params.bookingId));
  const [phase, setPhase] = useState<"pickup" | "return">("pickup");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<{ image_base64: string; captured_at: string }[]>([]);
  const [reports, setReports] = useState<HandoverReport[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!bookingId) {
      return;
    }
    const controller = new AbortController();
    fetchHandoverReports(bookingId, controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) {
          setReports(rows);
        }
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setError(caught instanceof Error ? caught.message : HANDOVER_SAVE_ERROR);
      });
    return () => controller.abort();
  }, [bookingId]);

  async function addPhotos(fromCamera: boolean) {
    setError("");
    setMessage("");
    try {
      const uris = await pickListingPhotos(fromCamera, 3 - photos.length);
      const next = [...photos];
      for (const uri of uris) {
        const image = jpegPayload(uri);
        if (!image) {
          throw new Error(HANDOVER_PHOTO_ERROR);
        }
        next.push({ image_base64: image, captured_at: new Date().toISOString() });
      }
      setPhotos(next.slice(0, 3));
    } catch (caught) {
      if (caught instanceof Error && caught.message) {
        setError(caught.message);
      }
    }
  }

  async function submit() {
    if (!bookingId || photos.length < 1 || busy) {
      setError("En az bir hasar fotoğrafı ekle.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await saveHandover({ bookingId, phase, note, photos });
      setPhotos([]);
      setNote("");
      setMessage("Tutanağa işlendi. Tarih ve saat sunucuda damgalandı.");
      setReports(await fetchHandoverReports(bookingId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : HANDOVER_SAVE_ERROR);
    } finally {
      setBusy(false);
    }
  }

  return (
    <RequireAuth>
      <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
        <View className="flex-1 gap-4 px-4 py-2">
          <View className="flex-row items-center gap-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Geri"
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/bookings"))}
              className="h-12 w-12 items-center justify-center rounded-full border border-slate-800"
            >
              <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
            </Pressable>
            <Text className="font-heading text-2xl text-ink">Teslim tutanağı</Text>
          </View>
          {!bookingId ? (
            <Text className="font-body text-base leading-6 text-muted">Tutanağı bir rezervasyon kartından aç.</Text>
          ) : (
            <View className="gap-4">
              <GlassCard>
                <View className="gap-3">
                  <Text className="font-body text-sm leading-5 text-muted">
                    Mevcut çizik ve hasarları alışta veya iadede çek. Fotoğraflar rezervasyonuna bağlanır ve yalnızca sana ve ekibe görünür.
                  </Text>
                  <View className="flex-row gap-2">
                    {(["pickup", "return"] as const).map((item) => (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        onPress={() => setPhase(item)}
                        className={`flex-1 items-center rounded-full border px-4 py-2 ${phase === item ? "border-secondary bg-secondary" : "border-slate-800"}`}
                      >
                        <Text className={`font-body-medium text-sm ${phase === item ? "text-onSecondary" : "text-ink"}`}>
                          {item === "pickup" ? "Alış" : "İade"}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextField label="Not" value={note} onChangeText={setNote} placeholder="Sağ kapıda çizik" maxLength={280} />
                  <Text className="font-body text-sm text-muted">{photos.length} / 3 fotoğraf</Text>
                  <View className="flex-row gap-2">
                    <Pressable
                      accessibilityRole="button"
                      disabled={photos.length >= 3 || busy}
                      onPress={() => void addPhotos(true)}
                      className="flex-1 items-center rounded-2xl border border-slate-800 px-4 py-4"
                    >
                      <Text className="font-body-medium text-base text-ink">Kamera</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={photos.length >= 3 || busy}
                      onPress={() => void addPhotos(false)}
                      className="flex-1 items-center rounded-2xl border border-slate-800 px-4 py-4"
                    >
                      <Text className="font-body-medium text-base text-ink">Galeri</Text>
                    </Pressable>
                  </View>
                  <PremiumButton label={busy ? "Kaydediliyor…" : "Tutanağı kaydet"} busy={busy} onPress={() => void submit()} />
                  {message ? <Text className="font-body text-sm leading-5 text-ink">{message}</Text> : null}
                  {error ? <Text className="font-body text-sm leading-5 text-urgency-stop">{error}</Text> : null}
                </View>
              </GlassCard>
              {reports.map((report) => (
                <GlassCard key={report.id}>
                  <View className="gap-1">
                    <Text className="font-body-medium text-base text-ink">{report.phase === "pickup" ? "Alış tutanağı" : "İade tutanağı"}</Text>
                    <Text className="font-body text-sm text-muted">{stamp(report.createdAt)}</Text>
                    {report.note ? <Text className="font-body text-sm leading-5 text-ink">{report.note}</Text> : null}
                    <Text className="font-body text-sm text-muted">{report.photos.length} fotoğraf</Text>
                    {report.photos.map((photo) => (
                      <Image
                        key={photo.id}
                        source={{ uri: `data:image/jpeg;base64,${photo.imageBase64}` }}
                        style={{ width: "100%", height: 160, borderRadius: 12 }}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                        accessibilityLabel={`Hasar fotoğrafı ${stamp(photo.createdAt)}`}
                      />
                    ))}
                  </View>
                </GlassCard>
              ))}
            </View>
          )}
        </View>
      </SafeAreaView>
    </RequireAuth>
  );
}
