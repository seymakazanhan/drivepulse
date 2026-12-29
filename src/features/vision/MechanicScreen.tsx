import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { formatPsiValue } from "../cars/labels";
import type { MechanicContext } from "../diagnostics/context";
import { isFriendlyTripError } from "../trips/errors";
import { fetchTrips } from "../trips/api";

import { diagnoseSound, saveAudioReport } from "../audio/api";
import { prepareClip } from "../audio/prepare";
import { SoundCards } from "../audio/SoundCards";
import { Studio } from "../audio/Studio";
import { AUDIO_FAILED, isFriendlyAudioError } from "../audio/errors";
import type { AudioDraft } from "../audio/clip";
import type { AcousticReport } from "../audio/report";

import { FIND_NEARBY_LABEL } from "../places/copy";
import { guideParams } from "../places/params";
import { FaqAskCard } from "../faq/FaqAskCard";
import { usePublishedFaq } from "../faq/usePublishedFaq";
import { FaqList } from "../support/FaqList";
import { SEND_REPORT_LABEL } from "../support/copy";

import { diagnoseCapture, fetchVehicleFacts, saveVisionReport } from "./api";
import { compressCapture } from "./compress";
import { isAbortError, isFriendlyVisionError, VISION_FAILED, VISION_LOAD } from "./errors";
import { ResultCards } from "./ResultCards";
import type { VisionReport } from "./report";
import { selectRental, type VehicleFacts } from "./vehicle";
import { Viewfinder } from "./Viewfinder";
import type { CaptureDraft } from "./image";

type Stage =
  | { name: "loading" }
  | { name: "error"; message: string }
  | { name: "idle" }
  | { name: "mismatch" }
  | { name: "camera"; vehicle: VehicleFacts }
  | { name: "studio"; vehicle: VehicleFacts }
  | { name: "reading"; vehicle: VehicleFacts; previewUri: string }
  | { name: "listening"; vehicle: VehicleFacts }
  | { name: "result"; vehicle: VehicleFacts; report: VisionReport; previewUri: string; jpeg: Awaited<ReturnType<typeof compressCapture>>; saveNote: string | null; diagnosticId: string | null }
  | { name: "sound"; vehicle: VehicleFacts; report: AcousticReport; clip: Awaited<ReturnType<typeof prepareClip>>; saveNote: string | null; diagnosticId: string | null }
  | { name: "failed"; vehicle: VehicleFacts; message: string }
  | { name: "sound-failed"; vehicle: VehicleFacts; message: string };

type MechanicScreenProps = {
  context: MechanicContext | null;
  psiLabel: string | null;
};

function messageOf(error: unknown, fallback: string): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (error instanceof Error && (isFriendlyVisionError(error.message) || isFriendlyAudioError(error.message) || isFriendlyTripError(error.message))) {
    return error.message;
  }
  return fallback;
}

function PulseCard() {
  const opacity = useSharedValue(0.45);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
  }, [opacity]);

  return (
    <Animated.View style={animatedStyle}>
      <GlassCard>
        <View className="gap-3">
          <View className="h-3 w-24 rounded-full bg-slate-800" />
          <View className="h-4 w-full rounded-md bg-slate-800" />
          <View className="h-4 w-4/5 rounded-md bg-slate-800" />
        </View>
      </GlassCard>
    </Animated.View>
  );
}

function ModeSwitch({ mode, onChange }: { mode: "light" | "sound"; onChange: (mode: "light" | "sound") => void }) {
  return (
    <View className="flex-row rounded-2xl border border-slate-800 bg-surface p-1">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: mode === "light" }}
        onPress={() => onChange("light")}
        className={`flex-1 items-center rounded-xl px-3 py-3 ${mode === "light" ? "bg-secondary" : ""}`}
      >
        <Text className={`font-body-medium text-sm ${mode === "light" ? "text-onSecondary" : "text-muted"}`}>İkaz ışığı</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: mode === "sound" }}
        onPress={() => onChange("sound")}
        className={`flex-1 items-center rounded-xl px-3 py-3 ${mode === "sound" ? "bg-secondary" : ""}`}
      >
        <Text className={`font-body-medium text-sm ${mode === "sound" ? "text-onSecondary" : "text-muted"}`}>Motor sesi</Text>
      </Pressable>
    </View>
  );
}

export function MechanicScreen({ context, psiLabel }: MechanicScreenProps) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ name: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const contextKey = context ? `${context.bookingId}:${context.carId}` : "";
  const faq = usePublishedFaq("translator");
  const [openFaq, setOpenFaq] = useState<string | null>(null);

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    setStage({ name: "loading" });
    setNotice(null);
    fetchTrips(controller.signal)
      .then(async (trips) => {
        if (controller.signal.aborted) {
          return;
        }
        const choice = selectRental(trips, new Date(), context);
        if (choice.status === "idle") {
          setStage({ name: "idle" });
          return;
        }
        if (choice.status === "mismatch") {
          setStage({ name: "mismatch" });
          return;
        }
        const vehicle = await fetchVehicleFacts(choice.trip.carId, choice.trip.id, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        setStage({ name: "camera", vehicle });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbortError(error)) {
          return;
        }
        setStage({ name: "error", message: messageOf(error, VISION_LOAD) });
      });
    return () => controller.abort();
  }, [attempt, context, contextKey]);

  async function onCapture(draft: CaptureDraft) {
    if (stage.name !== "camera") {
      return;
    }
    const vehicle = stage.vehicle;
    const controller = new AbortController();
    abortRef.current = controller;
    setNotice(null);
    setStage({ name: "reading", vehicle, previewUri: draft.uri });
    try {
      const jpeg = await compressCapture(draft);
      if (controller.signal.aborted) {
        return;
      }
      const result = await diagnoseCapture({ jpeg, vehicle, signal: controller.signal });
      if (controller.signal.aborted) {
        return;
      }
      setStage({
        name: "result",
        vehicle,
        report: result.report,
        previewUri: draft.uri,
        jpeg,
        saveNote: result.saveNote,
        diagnosticId: result.diagnosticId,
      });
    } catch (error: unknown) {
      if (controller.signal.aborted || isAbortError(error)) {
        setStage({ name: "camera", vehicle });
        return;
      }
      setStage({ name: "failed", vehicle, message: messageOf(error, VISION_FAILED) });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }

  async function onSound(draft: AudioDraft) {
    if (stage.name !== "studio") {
      return;
    }
    const vehicle = stage.vehicle;
    const controller = new AbortController();
    abortRef.current = controller;
    setNotice(null);
    setStage({ name: "listening", vehicle });
    try {
      const clip = await prepareClip(draft);
      if (controller.signal.aborted) {
        return;
      }
      const result = await diagnoseSound({ clip, vehicle, signal: controller.signal });
      if (controller.signal.aborted) {
        return;
      }
      setStage({ name: "sound", vehicle, report: result.report, clip, saveNote: result.saveNote, diagnosticId: result.diagnosticId });
    } catch (error: unknown) {
      if (controller.signal.aborted || isAbortError(error)) {
        setStage({ name: "studio", vehicle });
        return;
      }
      setStage({ name: "sound-failed", vehicle, message: messageOf(error, AUDIO_FAILED) });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }

  function cancelRead() {
    abortRef.current?.abort();
    if (stage.name === "reading") {
      setStage({ name: "camera", vehicle: stage.vehicle });
    }
    if (stage.name === "listening") {
      setStage({ name: "studio", vehicle: stage.vehicle });
    }
  }

  function switchMode(mode: "light" | "sound") {
    if (stage.name !== "camera" && stage.name !== "studio") {
      return;
    }
    setNotice(null);
    setStage(mode === "sound" ? { name: "studio", vehicle: stage.vehicle } : { name: "camera", vehicle: stage.vehicle });
  }

  const vehicle =
    stage.name === "camera" ||
    stage.name === "studio" ||
    stage.name === "reading" ||
    stage.name === "listening" ||
    stage.name === "result" ||
    stage.name === "sound" ||
    stage.name === "failed" ||
    stage.name === "sound-failed"
      ? stage.vehicle
      : null;
  const subtitle = vehicle
    ? `${vehicle.brand} ${vehicle.model} · ${vehicle.engineType} · ${formatPsiValue(vehicle.psi)}`
    : stage.name === "idle"
      ? "Aktif kiralama yok"
      : stage.name === "mismatch"
        ? "Bu kiralama aktif değil"
        : stage.name === "error"
          ? "Bağlantı bekleniyor"
          : psiLabel
            ? `Lastik basıncı ${psiLabel}`
            : "Aktif kiralama aranıyor";

  let body: ReactNode;
  if (stage.name === "loading") {
    body = (
      <View className="gap-4">
        <PulseCard />
        <PulseCard />
        <PulseCard />
      </View>
    );
  } else if (stage.name === "error") {
    body = (
      <View className="gap-4">
        <Text className="font-body text-base leading-6 text-muted">{stage.message}</Text>
        <Pressable accessibilityRole="button" onPress={() => setAttempt((value) => value + 1)} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
        </Pressable>
      </View>
    );
  } else if (stage.name === "idle" || stage.name === "mismatch") {
    body = (
      <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <GlassCard>
          <View className="gap-4">
            <Text className="font-body text-base leading-6 text-ink">
              {stage.name === "idle"
                ? "Aktif bir kiralaman yok. Tercüman, kiradaki aracın lastik basıncına göre konuşur."
                : "Bu bağlantıdaki kiralama şu an aktif değil. Tercüman, süren bir kiralamanın lastik basıncını kullanır."}
            </Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/bookings")} className="items-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover">
              <Text className="font-heading-semibold text-base text-onAccent">Rezervasyonlarım</Text>
            </Pressable>
          </View>
        </GlassCard>
        <FaqAskCard
          source="ai"
          title="Tercüman hakkında sor"
          hint="AI Arıza Tercümanı ile ilgili sorunu yaz. Sık gelenleri SSS bölümünde toplarız."
          redirect="/ai-mechanic"
        />
        {faq.loading ? <View className="h-16 rounded-2xl bg-slate-800" /> : <FaqList openId={openFaq} onToggle={(id) => setOpenFaq((current) => (current === id ? null : id))} items={faq.items} />}
      </ScrollView>
    );
  } else if (stage.name === "camera" || stage.name === "studio") {
    body = (
      <View className="min-h-0 flex-1 gap-4">
        <ModeSwitch mode={stage.name === "studio" ? "sound" : "light"} onChange={switchMode} />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/support", params: { source: "ai" } })}
          className="items-center rounded-2xl border border-slate-800 px-4 py-3"
        >
          <Text className="font-body-medium text-sm text-ink">Sık sorulanlar ve iletişim</Text>
        </Pressable>
        {stage.name === "camera" ? (
          <Viewfinder busy={false} notice={notice} onCapture={(draft) => void onCapture(draft)} onNotice={setNotice} />
        ) : (
          <Studio busy={false} notice={notice} onSubmit={(draft) => void onSound(draft)} onNotice={setNotice} />
        )}
      </View>
    );
  } else if (stage.name === "reading" || stage.name === "listening") {
    body = (
      <View className="gap-4">
        <Text className="font-body text-base leading-6 text-muted">
          {stage.name === "listening" ? "Motor sesi dinleniyor. Bu birkaç saniye sürer." : "İkaz okunuyor. Bu birkaç saniye sürer."}
        </Text>
        <PulseCard />
        <PulseCard />
        <PulseCard />
        <Pressable accessibilityRole="button" onPress={cancelRead} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">İsteği iptal et</Text>
        </Pressable>
      </View>
    );
  } else if (stage.name === "failed" || stage.name === "sound-failed") {
    body = (
      <View className="gap-4">
        <Text className="font-body text-base leading-6 text-muted">{stage.message}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setStage(stage.name === "sound-failed" ? { name: "studio", vehicle: stage.vehicle } : { name: "camera", vehicle: stage.vehicle })}
          className="items-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover"
        >
          <Text className="font-heading-semibold text-base text-onAccent">{stage.name === "sound-failed" ? "Yeniden kaydet" : "Yeniden çek"}</Text>
        </Pressable>
      </View>
    );
  } else if (stage.name === "sound") {
    body = (
      <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <SoundCards report={stage.report} />
        {stage.saveNote ? <Text className="font-body text-sm leading-5 text-muted">{stage.saveNote}</Text> : null}
        {!stage.diagnosticId ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void saveAudioReport(stage.vehicle, stage.report, stage.clip).then((diagnosticId) => {
                if (diagnosticId) {
                  setStage({ ...stage, diagnosticId, saveNote: null });
                }
              });
            }}
            className="items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="font-body-medium text-base text-ink">Kaydı yeniden dene</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: "/guide",
              params: guideParams({
                serviceType: stage.report.serviceType,
                psi: stage.vehicle.psi,
                brand: stage.vehicle.brand,
                model: stage.vehicle.model,
                action: stage.report.immediateAction,
                title: stage.report.soundName,
              }),
            })
          }
          className="items-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover"
        >
          <Text className="font-heading-semibold text-base text-onAccent">{FIND_NEARBY_LABEL}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const diagnosticId = stage.diagnosticId;
            router.push(diagnosticId ? { pathname: "/support", params: { diagnosticId } } : { pathname: "/support" });
          }}
          className="items-center rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Text className="font-body-medium text-base text-ink">{SEND_REPORT_LABEL}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setStage({ name: "studio", vehicle: stage.vehicle })}
          className="items-center rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Text className="font-body-medium text-base text-ink">Başka bir ses kaydet</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/diagnostics")} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">Teşhis geçmişi</Text>
        </Pressable>
        <FaqAskCard
          source="ai"
          title="Tercüman hakkında sor"
          hint="Bu sonuç veya AI Tercüman hakkında sorunu yaz. Sık gelenleri SSS'ye ekleriz."
          redirect="/ai-mechanic"
        />
      </ScrollView>
    );
  } else {
    body = (
      <ScrollView contentContainerStyle={{ gap: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <ResultCards report={stage.report} previewUri={stage.previewUri} />
        {stage.saveNote ? <Text className="font-body text-sm leading-5 text-muted">{stage.saveNote}</Text> : null}
        {!stage.diagnosticId ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void saveVisionReport(stage.vehicle, stage.report, stage.jpeg).then((diagnosticId) => {
                if (diagnosticId) {
                  setStage({ ...stage, diagnosticId, saveNote: null });
                }
              });
            }}
            className="items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="font-body-medium text-base text-ink">Kaydı yeniden dene</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: "/guide",
              params: guideParams({
                serviceType: stage.report.serviceType,
                psi: stage.vehicle.psi,
                brand: stage.vehicle.brand,
                model: stage.vehicle.model,
                action: stage.report.immediateAction,
                title: stage.report.lightName,
              }),
            })
          }
          className="items-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover"
        >
          <Text className="font-heading-semibold text-base text-onAccent">{FIND_NEARBY_LABEL}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const diagnosticId = stage.diagnosticId;
            router.push(diagnosticId ? { pathname: "/support", params: { diagnosticId } } : { pathname: "/support" });
          }}
          className="items-center rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Text className="font-body-medium text-base text-ink">{SEND_REPORT_LABEL}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setStage({ name: "camera", vehicle: stage.vehicle })}
          className="items-center rounded-2xl border border-slate-800 px-4 py-4"
        >
          <Text className="font-body-medium text-base text-ink">Başka bir ışık çek</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/diagnostics")} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">Teşhis geçmişi</Text>
        </Pressable>
        <FaqAskCard
          source="ai"
          title="Tercüman hakkında sor"
          hint="Bu sonuç veya AI Tercüman hakkında sorunu yaz. Sık gelenleri SSS'ye ekleriz."
          redirect="/ai-mechanic"
        />
      </ScrollView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-3 px-4 pb-4 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          onPress={goBack}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">AI Arıza Tercümanı</Text>
          <Text className="font-body text-sm text-muted" numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
      </View>
      <View className={`min-h-0 flex-1 ${stage.name === "camera" || stage.name === "studio" ? "px-4 pb-4" : "px-4"}`}>{body}</View>
    </SafeAreaView>
  );
}
