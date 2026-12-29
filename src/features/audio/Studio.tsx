import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from "expo-av";
import { Mic, Square } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { AUDIO_MAX_ACCEPTED_MS, AUDIO_MAX_BYTES, AUDIO_MAX_MS, AUDIO_MIN_MS, mimeFromUri, parseAudioDraft, type AudioDraft } from "./clip";
import { AUDIO_CLIP, AUDIO_LONG, AUDIO_PERMISSION, AUDIO_SHORT } from "./errors";
import { levelFromMeter, pushWave, recordClock, restWave, WAVE_BAR_COUNT } from "./waveform";
import { watchWebLevel } from "./webMeter";

type StudioProps = {
  busy: boolean;
  notice: string | null;
  onSubmit: (draft: AudioDraft) => void;
  onNotice: (message: string | null) => void;
};

const recordingOptions: Audio.RecordingOptions = {
  ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  android: {
    ...Audio.RecordingOptionsPresets.HIGH_QUALITY.android,
    maxFileSize: AUDIO_MAX_BYTES,
  },
};

function WaveBar({ index, levels }: { index: number; levels: SharedValue<number[]> }) {
  const style = useAnimatedStyle(() => {
    const level = levels.value[index] ?? 0.12;
    return {
      height: 8 + level * 72,
      opacity: 0.45 + level * 0.55,
    };
  });
  return <Animated.View style={style} className="w-1.5 rounded-full bg-secondary" />;
}

export function Studio({ busy, notice, onSubmit, onNotice }: StudioProps) {
  const [permission, requestPermission] = Audio.usePermissions();
  const [phase, setPhase] = useState<"idle" | "recording" | "ready">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [draft, setDraft] = useState<AudioDraft | null>(null);
  const levels = useSharedValue(restWave());
  const pulse = useSharedValue(1);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const stopping = useRef(false);
  const mounted = useRef(true);
  const meterStop = useRef<(() => void) | null>(null);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const clock = recordClock(elapsed);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      meterStop.current?.();
      const recording = recordingRef.current;
      recordingRef.current = null;
      void recording?.stopAndUnloadAsync();
    };
  }, []);

  useEffect(() => {
    pulse.value = phase === "recording" ? withRepeat(withTiming(1.06, { duration: 700 }), -1, true) : withTiming(1, { duration: 180 });
  }, [phase, pulse]);

  function applyLevel(db: number) {
    levels.value = pushWave(levels.value, levelFromMeter(db));
  }

  async function finish() {
    const recording = recordingRef.current;
    if (!recording || stopping.current) {
      return;
    }
    stopping.current = true;
    meterStop.current?.();
    meterStop.current = null;
    try {
      const status = await recording.stopAndUnloadAsync();
      const uri = recording.getURI();
      recordingRef.current = null;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false });
      if (!mounted.current) {
        return;
      }
      const durationMs = Math.round(status.durationMillis);
      if (durationMs < AUDIO_MIN_MS) {
        onNotice(AUDIO_SHORT);
        setDraft(null);
        setPhase("idle");
        setElapsed(0);
        levels.value = restWave();
        return;
      }
      const mimeType = mimeFromUri(uri ?? "") ?? (Platform.OS === "web" ? "audio/webm" : "audio/mp4");
      const next = parseAudioDraft({ uri, mimeType, durationMs });
      if (!next) {
        onNotice(durationMs > AUDIO_MAX_ACCEPTED_MS ? AUDIO_LONG : AUDIO_CLIP);
        setDraft(null);
        setPhase("idle");
        setElapsed(0);
        return;
      }
      onNotice(null);
      setDraft(next);
      setElapsed(next.durationMs);
      setPhase("ready");
    } catch {
      if (mounted.current) {
        onNotice(AUDIO_CLIP);
        setPhase("idle");
        setElapsed(0);
      }
    } finally {
      stopping.current = false;
    }
  }

  async function start() {
    if (busy || phase === "recording" || stopping.current) {
      return;
    }
    onNotice(null);
    const current = permission?.granted ? permission : await requestPermission();
    if (!current.granted) {
      onNotice(AUDIO_PERMISSION);
      return;
    }
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        interruptionModeIOS: InterruptionModeIOS.DoNotMix,
        interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
        staysActiveInBackground: false,
      });
      const recording = new Audio.Recording();
      recording.setProgressUpdateInterval(100);
      recording.setOnRecordingStatusUpdate((status) => {
        if (!mounted.current) {
          return;
        }
        setElapsed(status.durationMillis);
        if (typeof status.metering === "number") {
          applyLevel(status.metering);
        }
        if (status.isRecording && status.durationMillis >= AUDIO_MAX_MS) {
          void finish();
        }
      });
      await recording.prepareToRecordAsync(recordingOptions);
      recordingRef.current = recording;
      await recording.startAsync();
      if (Platform.OS === "web") {
        meterStop.current = watchWebLevel((db) => {
          if (mounted.current && recordingRef.current) {
            applyLevel(db);
          }
        });
      }
      if (!mounted.current) {
        await recording.stopAndUnloadAsync();
        return;
      }
      setDraft(null);
      setElapsed(0);
      levels.value = restWave();
      setPhase("recording");
    } catch {
      const recording = recordingRef.current;
      recordingRef.current = null;
      void recording?.stopAndUnloadAsync();
      meterStop.current?.();
      meterStop.current = null;
      if (mounted.current) {
        onNotice(AUDIO_CLIP);
        setPhase("idle");
      }
    }
  }

  function reset() {
    setDraft(null);
    setElapsed(0);
    setPhase("idle");
    levels.value = restWave();
    onNotice(null);
  }

  const granted = permission?.granted === true;
  const bars = Array.from({ length: WAVE_BAR_COUNT }, (_, index) => index);

  return (
    <View className="min-h-0 flex-1 gap-4">
      <GlassCard>
        <View className="gap-4">
          <Text className="font-body text-base leading-6 text-ink">
            Motoru rölantide çalıştır ve mikrofonu kaputa doğru tut. 10 saniye dolunca gönderebilirsin, 15 saniyede kayıt durur.
          </Text>
          <Text className="text-center font-heading text-4xl text-ink" accessibilityLabel={`Kayıt süresi ${clock.label}`}>
            {clock.label}
          </Text>
          <Text className="text-center font-body text-sm leading-5 text-muted">{clock.hint}</Text>
          <View className="h-1.5 overflow-hidden rounded-full bg-slate-800">
            <View className="h-full rounded-full bg-secondary" style={{ width: `${Math.round(clock.progress * 100)}%` }} />
          </View>
          <View className="h-24 flex-row items-end justify-between">
            {bars.map((index) => (
              <WaveBar key={index} index={index} levels={levels} />
            ))}
          </View>
        </View>
      </GlassCard>

      {notice ? <Text className="font-body text-sm leading-5 text-muted">{notice}</Text> : null}

      {permission != null && !granted ? (
        <Pressable accessibilityRole="button" onPress={() => void requestPermission()} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
          <Text className="font-body-medium text-base text-ink">Mikrofonu aç</Text>
        </Pressable>
      ) : null}

      {phase === "ready" && draft ? (
        <View className="gap-3">
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => onSubmit(draft)}
            className="items-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover"
          >
            <Text className="font-heading-semibold text-base text-onAccent">Sesini yorumla</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={reset} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
            <Text className="font-body-medium text-base text-ink">Yeniden kaydet</Text>
          </Pressable>
        </View>
      ) : (
        <View className="items-center py-2">
          <Animated.View style={pulseStyle}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={phase === "recording" ? "Kaydı bitir" : "Kaydı başlat"}
              disabled={busy || (permission != null && !granted)}
              onPress={() => void (phase === "recording" ? finish() : start())}
              className="h-20 w-20 items-center justify-center rounded-full border-2 border-accent bg-surface"
            >
              {phase === "recording" ? (
                <Square color={colors.accent} size={22} strokeWidth={1.75} />
              ) : (
                <Mic color={colors.accent} size={24} strokeWidth={1.75} />
              )}
            </Pressable>
          </Animated.View>
        </View>
      )}
    </View>
  );
}
