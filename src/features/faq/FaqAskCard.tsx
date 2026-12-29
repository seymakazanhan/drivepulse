import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { TextField } from "../../components/ui/TextField";
import type { FaqQuestionSource } from "../../services/database.types";
import { useAuthStore } from "../auth/store";

import { sendFaqQuestion } from "./api";
import { FAQ_AUTH, FAQ_SEND_ERROR, isFriendlyFaqError } from "./errors";
import { FAQ_QUESTION_MAX } from "./schema";

type FaqAskCardProps = {
  source: FaqQuestionSource;
  carId?: string | null;
  title?: string;
  hint?: string;
  redirect?: string;
};

export function FaqAskCard({
  source,
  carId = null,
  title = "Bize sor",
  hint = "Kiralama, teslim veya araç hakkında yaz. Sık gelen soruları SSS'ye ekleriz.",
  redirect = "/support",
}: FaqAskCardProps) {
  const router = useRouter();
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!userId) {
      router.push({ pathname: "/login", params: { redirect } });
      return;
    }
    if (busy || sent) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await sendFaqQuestion({ body, source, carId });
      setSent(true);
      setBody("");
    } catch (caught: unknown) {
      const message = caught instanceof Error && isFriendlyFaqError(caught.message) ? caught.message : FAQ_SEND_ERROR;
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <GlassCard>
      <View className="gap-3">
        <Text className="font-heading text-lg text-ink">{title}</Text>
        <Text className="font-body text-sm leading-5 text-muted">{hint}</Text>
        {userId ? (
          <>
            <TextField
              label="Sorun"
              value={body}
              onChangeText={(value) => {
                setBody(value);
                setSent(false);
              }}
              placeholder="Örneğin: Bu aracı havaalanına teslim alabilir miyim?"
              autoCapitalize="sentences"
              maxLength={FAQ_QUESTION_MAX}
              multiline
            />
            <PremiumButton
              label={sent ? "Soru iletildi" : busy ? "İletiliyor…" : "Soruyu gönder"}
              busy={busy}
              onPress={() => void submit()}
            />
            {sent ? (
              <Text className="font-body text-sm leading-5 text-ink">
                Sorun ekibe ulaştı. Yanıt burada ve SSS bölümünde görünebilir.
              </Text>
            ) : null}
          </>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/login", params: { redirect } })}
            className="items-center rounded-2xl border border-slate-800 px-4 py-4"
          >
            <Text className="font-body-medium text-base text-ink">Giriş yap ve sor</Text>
          </Pressable>
        )}
        {error ? <Text className="font-body text-sm leading-5 text-muted">{error === FAQ_AUTH ? FAQ_AUTH : error}</Text> : null}
      </View>
    </GlassCard>
  );
}
