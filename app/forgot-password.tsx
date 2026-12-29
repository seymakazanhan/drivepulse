import { useState } from "react";
import { useRouter } from "expo-router";

import { Text } from "react-native";

import { PremiumButton } from "../src/components/ui/PremiumButton";
import { FormNotice, InlineLink, TextField } from "../src/components/ui/TextField";
import { RESET_SENT_NOTICE, requestPasswordReset } from "../src/features/auth/api";
import { AuthScaffold } from "../src/features/auth/AuthScaffold";
import { friendlyAuthError } from "../src/features/auth/errors";
import { emailSchema, fieldMessages } from "../src/features/auth/schemas";
import { z } from "zod";

const schema = z.object({ email: emailSchema });

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setFormError(null);
    setNotice(null);
    const parsed = schema.safeParse({ email });
    if (!parsed.success) {
      setErrors(fieldMessages(parsed.error, ["email"]));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await requestPasswordReset(parsed.data.email);
      setNotice(RESET_SENT_NOTICE);
    } catch (error) {
      setFormError(friendlyAuthError(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScaffold title="Şifre yenile" subtitle="E-postana bir kod gelir. Kodla yeni şifreni yazarsın.">
      <TextField
        label="E-posta"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        placeholder="ad@ornek.com"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
      />
      {formError ? <FormNotice>{formError}</FormNotice> : null}
      {notice ? <Text className="font-body text-sm leading-5 text-ink">{notice}</Text> : null}
      <PremiumButton label={loading ? "Gönderiliyor…" : "Kod gönder"} busy={loading} onPress={() => void submit()} />
      <InlineLink label="Kodu aldım, yeni şifre yaz" onPress={() => router.push({ pathname: "/reset-password", params: { email } })} />
      <InlineLink label="Girişe dön" onPress={() => router.replace("/login")} />
    </AuthScaffold>
  );
}
