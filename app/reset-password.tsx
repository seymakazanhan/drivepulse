import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { z } from "zod";

import { PremiumButton } from "../src/components/ui/PremiumButton";
import { FormNotice, InlineLink, TextField } from "../src/components/ui/TextField";
import { confirmPasswordReset } from "../src/features/auth/api";
import { AuthScaffold } from "../src/features/auth/AuthScaffold";
import { friendlyAuthError } from "../src/features/auth/errors";
import { emailSchema, fieldMessages, passwordSchema } from "../src/features/auth/schemas";

const schema = z.object({
  email: emailSchema,
  token: z.string().trim().regex(/^\d{8}$/, "E-postadaki 8 haneli kodu yaz."),
  password: passwordSchema,
});

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string | string[] }>();
  const initialEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  const [email, setEmail] = useState(initialEmail ?? "");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [hidden, setHidden] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit() {
    setFormError(null);
    const parsed = schema.safeParse({ email, token, password });
    if (!parsed.success) {
      setErrors(fieldMessages(parsed.error, ["email", "token", "password"]));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await confirmPasswordReset(parsed.data.email, parsed.data.token, parsed.data.password);
      router.replace("/login");
    } catch (error) {
      setFormError(friendlyAuthError(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScaffold title="Yeni şifre" subtitle="E-postadaki kodu ve yeni şifreni yaz.">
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
      <TextField
        label="Yenileme kodu"
        value={token}
        onChangeText={setToken}
        error={errors.token}
        placeholder="6 haneli kod"
        keyboardType="number-pad"
        autoComplete="off"
        textContentType="none"
        maxLength={12}
      />
      <TextField
        label="Yeni şifre"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        placeholder="En az 8 karakter"
        secureTextEntry={hidden}
        onToggleSecure={() => setHidden((value) => !value)}
        autoComplete="password"
        textContentType="newPassword"
      />
      {formError ? <FormNotice>{formError}</FormNotice> : null}
      <PremiumButton label={loading ? "Kaydediliyor…" : "Şifreyi kaydet"} busy={loading} onPress={() => void submit()} />
      <InlineLink label="Girişe dön" onPress={() => router.replace("/login")} />
    </AuthScaffold>
  );
}
