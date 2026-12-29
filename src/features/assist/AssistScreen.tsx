import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, Phone } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { TextField } from "../../components/ui/TextField";
import { colors } from "../../theme/tokens";
import { RequireAuth } from "../auth/RequireAuth";
import { parseCarId } from "../cars/ids";
import { readCurrentFix } from "../places/locate";
import { CALL_ROADSIDE_LABEL } from "../support/copy";
import { ROAD_ASSIST_LABEL, openRoadsideCall } from "../support/phone";

import { ASSIST_SAVE_ERROR, saveAssistRequest } from "./api";

function readParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function AssistScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ bookingId?: string | string[] }>();
  const bookingId = parseCarId(readParam(params.bookingId));
  const [kind, setKind] = useState<"accident" | "breakdown">("breakdown");
  const [note, setNote] = useState("");
  const [shareLocation, setShareLocation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [calling, setCalling] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function callNow() {
    setCalling(true);
    setError("");
    try {
      const opened = await openRoadsideCall(Linking.openURL);
      if (!opened) {
        throw new Error("Arama başlatılamadı. Numarayı kendin çevirebilirsin.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Arama başlatılamadı. Numarayı kendin çevirebilirsin.");
    } finally {
      setCalling(false);
    }
  }

  async function send() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      let latitude: number | null = null;
      let longitude: number | null = null;
      if (shareLocation) {
        const fix = await readCurrentFix();
        latitude = fix.latitude;
        longitude = fix.longitude;
      }
      await saveAssistRequest({ bookingId, kind, note, latitude, longitude });
      setMessage(shareLocation ? "Konumunla birlikte destek kaydı iletildi." : "Destek kaydı iletildi. Konum paylaşılmadı.");
      setNote("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : ASSIST_SAVE_ERROR);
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
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
              className="h-12 w-12 items-center justify-center rounded-full border border-slate-800"
            >
              <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
            </Pressable>
            <Text className="font-heading text-2xl text-ink">Yol yardım</Text>
          </View>
          <GlassCard>
            <View className="gap-4">
              <View className="flex-row items-center gap-3">
                <Phone color={colors.muted} size={18} strokeWidth={1.75} />
                <Text className="font-heading text-lg text-ink">Acil destek</Text>
              </View>
              <Text className="font-body text-base leading-6 text-ink">
                Kaza veya arızada hattı hemen ara. Konum paylaşmak isteğe bağlıdır; arama için konum gerekmez.
              </Text>
              <Text className="font-heading-semibold text-xl text-secondary">{ROAD_ASSIST_LABEL}</Text>
              <PremiumButton label={calling ? "Aranıyor…" : CALL_ROADSIDE_LABEL} busy={calling} onPress={() => void callNow()} />
            </View>
          </GlassCard>
          <GlassCard>
            <View className="gap-3">
              <View className="flex-row gap-2">
                {(["breakdown", "accident"] as const).map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="button"
                    onPress={() => setKind(item)}
                    className={`flex-1 items-center rounded-full border px-4 py-2 ${kind === item ? "border-secondary bg-secondary" : "border-slate-800"}`}
                  >
                    <Text className={`font-body-medium text-sm ${kind === item ? "text-onSecondary" : "text-ink"}`}>
                      {item === "breakdown" ? "Arıza" : "Kaza"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TextField label="Kısa not" value={note} onChangeText={setNote} placeholder="Sağ şeritte, motor durdu" maxLength={280} />
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: shareLocation }}
                onPress={() => setShareLocation((value) => !value)}
                className="flex-row items-center gap-3"
              >
                <View className={`h-5 w-5 rounded border ${shareLocation ? "border-secondary bg-secondary" : "border-slate-800"}`} />
                <Text className="flex-1 font-body text-sm leading-5 text-ink">Konumumu destek kaydına ekle</Text>
              </Pressable>
              <PremiumButton label={busy ? "İletiliyor…" : "Destek kaydı gönder"} busy={busy} onPress={() => void send()} />
              {message ? <Text className="font-body text-sm leading-5 text-ink">{message}</Text> : null}
              {error ? <Text className="font-body text-sm leading-5 text-urgency-stop">{error}</Text> : null}
            </View>
          </GlassCard>
        </View>
      </SafeAreaView>
    </RequireAuth>
  );
}
