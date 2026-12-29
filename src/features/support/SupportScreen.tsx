import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, Phone } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { TextField } from "../../components/ui/TextField";
import { UrgencyBadge } from "../../components/ui/UrgencyBadge";
import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { useAuthStore } from "../auth/store";
import { fetchDiagnosticById, fetchDiagnostics } from "../diagnostics/api";
import { urgencyLevel, type DiagnosticItem } from "../diagnostics/history";

import { FaqAskCard } from "../faq/FaqAskCard";
import { usePublishedFaq } from "../faq/usePublishedFaq";

import { fetchOwnSupport, sendDiagnosticReport, sendSupportNote, type OwnSupport } from "./api";
import { CALL_ROADSIDE_LABEL, SEND_REPORT_LABEL, SUPPORT_SENT } from "./copy";
import {
  isFriendlySupportError,
  SUPPORT_CALL_ERROR,
  SUPPORT_EMPTY,
  SUPPORT_LOAD_ERROR,
  SUPPORT_MISSING,
  SUPPORT_SEND_ERROR,
} from "./errors";
import { LEGAL_DOCUMENTS, legalPath } from "../legal/documents";

import { FaqList } from "./FaqList";
import { parseDiagnosticId, parseSupportCarId, parseSupportSource } from "./params";
import { openRoadsideCall, ROAD_ASSIST_LABEL } from "./phone";

type ReportState =
  | { status: "loading" }
  | { status: "signed-out" }
  | { status: "empty" }
  | { status: "missing" }
  | { status: "error"; message: string }
  | { status: "ready"; item: DiagnosticItem };

function messageOf(error: unknown, fallback = SUPPORT_LOAD_ERROR): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (error instanceof Error && isFriendlySupportError(error.message)) {
    return error.message;
  }
  return fallback;
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

export function SupportScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    diagnosticId?: string | string[];
    carId?: string | string[];
    source?: string | string[];
  }>();
  const diagnosticId = parseDiagnosticId(params.diagnosticId);
  const carId = parseSupportCarId(params.carId);
  const source = parseSupportSource(params.source);
  const faq = usePublishedFaq();
  const initialized = useAuthStore((state) => state.initialized);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [openFaq, setOpenFaq] = useState<string | null>(null);
  const [report, setReport] = useState<ReportState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [calling, setCalling] = useState(false);
  const [callError, setCallError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [noteSent, setNoteSent] = useState(false);
  const [tickets, setTickets] = useState<OwnSupport[]>([]);
  const sendAbort = useRef<AbortController | null>(null);

  const toggleFaq = useCallback((id: string) => {
    setOpenFaq((current) => (current === id ? null : id));
  }, []);

  useEffect(() => {
    return () => sendAbort.current?.abort();
  }, []);

  useEffect(() => {
    if (!initialized) {
      return;
    }
    if (!userId) {
      setReport({ status: "signed-out" });
      return;
    }
    const controller = new AbortController();
    setReport({ status: "loading" });
    setSendError(null);
    const load = diagnosticId
      ? fetchDiagnosticById(diagnosticId, controller.signal)
      : fetchDiagnostics(controller.signal).then((rows) => rows[0] ?? null);
    load
      .then((item) => {
        if (controller.signal.aborted) {
          return;
        }
        if (!item) {
          setReport({ status: diagnosticId ? "missing" : "empty" });
          return;
        }
        setReport({ status: "ready", item });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbort(error)) {
          return;
        }
        setReport({ status: "error", message: messageOf(error) });
      });
    return () => controller.abort();
  }, [attempt, diagnosticId, initialized, userId]);

  useEffect(() => {
    if (!userId) {
      setTickets([]);
      return;
    }
    const controller = new AbortController();
    fetchOwnSupport(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) {
          setTickets(rows);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setTickets([]);
        }
      });
    return () => controller.abort();
  }, [attempt, sentId, noteSent, userId]);

  async function callRoadside() {
    if (calling) {
      return;
    }
    setCalling(true);
    setCallError(null);
    const opened = await openRoadsideCall(Linking.openURL);
    if (!opened) {
      setCallError(SUPPORT_CALL_ERROR);
    }
    setCalling(false);
  }

  async function sendNote() {
    if (!userId || noteBusy || noteSent) {
      return;
    }
    setNoteBusy(true);
    setSendError(null);
    try {
      await sendSupportNote(note);
      setNoteSent(true);
      setNote("");
    } catch (error: unknown) {
      setSendError(messageOf(error, SUPPORT_SEND_ERROR));
    } finally {
      setNoteBusy(false);
    }
  }

  async function sendReport() {
    if (report.status !== "ready" || sending || sentId === report.item.id) {
      return;
    }
    if (!userId) {
      router.push({ pathname: "/login", params: { redirect: "/support" } });
      return;
    }
    sendAbort.current?.abort();
    const controller = new AbortController();
    sendAbort.current = controller;
    setSending(true);
    setSendError(null);
    try {
      await sendDiagnosticReport(report.item, controller.signal);
      if (!controller.signal.aborted) {
        setSentId(report.item.id);
      }
    } catch (error: unknown) {
      if (controller.signal.aborted || isAbort(error)) {
        return;
      }
      setSendError(messageOf(error, SUPPORT_SEND_ERROR));
    } finally {
      if (sendAbort.current === controller) {
        setSending(false);
      }
    }
  }

  const ready = report.status === "ready" ? report.item : null;
  const sent = ready != null && sentId === ready.id;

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
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">İletişim</Text>
          <Text className="font-body text-sm text-muted">Kiralama sorusu, yol yardım ve SSS</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <View className="gap-4 px-4">
          <FaqAskCard
            source={source === "ai" ? "ai" : carId ? "rental" : source}
            carId={carId}
            title={carId ? "Bu araç hakkında sor" : source === "ai" ? "AI Tercüman hakkında sor" : "Bize sor"}
            hint={
              carId
                ? "Seçtiğin araç için teslim, uygunluk veya kiralama sorunu yaz. Sık gelenleri SSS'ye ekleriz."
                : "Kiralama, teslim veya AI Tercüman hakkında yaz. Sık gelen soruları SSS'ye ekleriz."
            }
          />

          <GlassCard>
            <View className="gap-4">
              <View className="flex-row items-center gap-3">
                <Phone color={colors.muted} size={18} strokeWidth={1.75} />
                <Text className="font-heading text-lg text-ink">7/24 Yol Yardım</Text>
              </View>
              <Text className="font-body text-base leading-6 text-ink">
                Kaza, lastik, motor ya da kilit. Bu düğme DrivePulse yol yardım hattını doğrudan arar.
              </Text>
              <Text className="font-heading-semibold text-xl text-secondary">{ROAD_ASSIST_LABEL}</Text>
              <PremiumButton label={CALL_ROADSIDE_LABEL} busy={calling} onPress={() => void callRoadside()} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Yol yardım ve acil destek"
                onPress={() => router.push("/assist")}
                className="items-center rounded-2xl border border-slate-800 px-4 py-4"
              >
                <Text className="font-body-medium text-base text-ink">Kaza veya arıza kaydı aç</Text>
              </Pressable>
              {callError ? <Text className="font-body text-sm leading-5 text-muted">{callError}</Text> : null}
            </View>
          </GlassCard>

          <GlassCard>
            <View className="gap-4">
              <Text className="font-heading text-lg text-ink">Teşhis raporunu ilet</Text>
              <Text className="font-body text-sm leading-5 text-muted">
                Yazılı teşhis özeti destek ekibine gider. Fotoğraf ve ses kaydı bu iletide yok.
              </Text>
              {report.status === "loading" ? (
                <View className="gap-2">
                  <View className="h-4 w-2/3 rounded-md bg-slate-800" />
                  <View className="h-4 w-full rounded-md bg-slate-800" />
                  <View className="h-12 w-full rounded-2xl bg-slate-800" />
                </View>
              ) : null}
              {report.status === "signed-out" ? (
                <View className="gap-4">
                  <Text className="font-body text-base leading-6 text-ink">
                    Raporu iletmek için giriş yap. Yol yardımı araması giriş istemez.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: "/login", params: { redirect: "/support" } })}
                    className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                  >
                    <Text className="font-body-medium text-base text-ink">Giriş yap</Text>
                  </Pressable>
                </View>
              ) : null}
              {report.status === "empty" ? (
                <View className="gap-3">
                  <Text className="font-body text-base leading-6 text-muted">{SUPPORT_EMPTY}</Text>
                  <Text className="font-body text-sm leading-5 text-muted">Kayıt yoksa kısa bir not bırakabilirsin. En az 24 karakter yaz.</Text>
                </View>
              ) : null}
              {report.status === "missing" ? <Text className="font-body text-base leading-6 text-muted">{SUPPORT_MISSING}</Text> : null}
              {report.status === "error" ? (
                <View className="gap-4">
                  <Text className="font-body text-base leading-6 text-muted">{report.message}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setAttempt((value) => value + 1)}
                    className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                  >
                    <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
                  </Pressable>
                </View>
              ) : null}
              {ready ? (
                <View className="gap-3">
                  <View className="flex-row items-center justify-between gap-3">
                    <Text className="flex-1 font-heading text-base text-ink">{ready.lightName ?? "Uyarı kaydı"}</Text>
                    <UrgencyBadge level={urgencyLevel(ready.urgency)} />
                  </View>
                  {ready.brand && ready.model ? (
                    <Text className="font-body-medium text-sm text-ink">
                      {ready.brand} {ready.model}
                    </Text>
                  ) : null}
                  <Text className="font-body text-base leading-6 text-ink" numberOfLines={4}>
                    {ready.explanation}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    disabled={sending || sent}
                    onPress={() => void sendReport()}
                    className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                  >
                    <Text className="font-body-medium text-base text-ink">
                      {sent ? "Rapor iletildi" : sending ? "İletiliyor…" : SEND_REPORT_LABEL}
                    </Text>
                  </Pressable>
                  {sending ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => sendAbort.current?.abort()}
                      className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                    >
                      <Text className="font-body-medium text-base text-ink">İsteği iptal et</Text>
                    </Pressable>
                  ) : null}
                  {sent ? <Text className="font-body text-sm leading-5 text-ink">{SUPPORT_SENT}</Text> : null}
                  {sendError ? <Text className="font-body text-sm leading-5 text-muted">{sendError}</Text> : null}
                </View>
              ) : null}
            </View>
          </GlassCard>

          {userId ? (
            <GlassCard>
              <View className="gap-3">
                <Text className="font-heading text-lg text-ink">Destek notu</Text>
                <Text className="font-body text-sm leading-5 text-muted">Teşhis kaydı olmasa da ekibe yazabilirsin. En az 24 karakter.</Text>
                <TextField
                  label="Not"
                  value={note}
                  onChangeText={(value) => {
                    setNote(value);
                    setNoteSent(false);
                  }}
                  placeholder="Kısaca ne olduğunu yaz"
                  autoCapitalize="sentences"
                  maxLength={2000}
                />
                <PremiumButton
                  label={noteSent ? "Not iletildi" : noteBusy ? "İletiliyor…" : "Notu gönder"}
                  busy={noteBusy}
                  onPress={() => void sendNote()}
                />
                {noteSent ? <Text className="font-body text-sm leading-5 text-ink">{SUPPORT_SENT}</Text> : null}
              </View>
            </GlassCard>
          ) : null}

          {tickets.length > 0 ? (
            <GlassCard>
              <View className="gap-4">
                <Text className="font-heading text-lg text-ink">Gönderdiğin talepler</Text>
                {tickets.map((ticket) => (
                  <View key={ticket.id} className="gap-1 border-t border-slate-800 pt-3">
                    <Text className="font-body text-sm text-muted">{ticket.status === "resolved" ? "Yanıtlandı" : ticket.status === "in_progress" ? "İnceleniyor" : "Açık"}</Text>
                    <Text className="font-body text-sm leading-5 text-ink" numberOfLines={4}>
                      {ticket.body}
                    </Text>
                    {ticket.adminReply ? <Text className="font-body text-sm leading-5 text-ink">{ticket.adminReply}</Text> : null}
                  </View>
                ))}
              </View>
            </GlassCard>
          ) : null}

          {faq.loading ? (
            <View className="gap-2">
              <View className="h-4 w-1/2 rounded-md bg-slate-800" />
              <View className="h-16 w-full rounded-2xl bg-slate-800" />
              <View className="h-16 w-full rounded-2xl bg-slate-800" />
            </View>
          ) : (
            <FaqList openId={openFaq} onToggle={toggleFaq} items={faq.items} />
          )}

          <GlassCard>
            <View className="gap-3">
              <Text className="font-heading text-lg text-ink">Yasal metinler</Text>
              {LEGAL_DOCUMENTS.map((document) => (
                <Pressable key={document.slug} accessibilityRole="link" onPress={() => router.push(legalPath(document.slug))}>
                  <Text className="font-body-medium text-sm text-ink">{document.title}</Text>
                </Pressable>
              ))}
            </View>
          </GlassCard>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
