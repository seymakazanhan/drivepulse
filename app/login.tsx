import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { PremiumButton } from "../src/components/ui/PremiumButton";
import { FormNotice, InlineLink, TextField } from "../src/components/ui/TextField";
import { AuthScaffold } from "../src/features/auth/AuthScaffold";
import { friendlyAuthError } from "../src/features/auth/errors";
import { nextTarget } from "../src/features/auth/redirect";
import { useNavigatorReady } from "../src/features/auth/useNavigatorReady";
import { fieldMessages, loginSchema } from "../src/features/auth/schemas";
import { useAuthStore } from "../src/features/auth/store";

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    redirect?: string | string[];
    carId?: string | string[];
    pickup?: string | string[];
    dropoff?: string | string[];
    pnr?: string | string[];
  }>();
  const redirect = Array.isArray(params.redirect) ? params.redirect[0] : params.redirect;
  const carId = Array.isArray(params.carId) ? params.carId[0] : params.carId;
  const pickup = Array.isArray(params.pickup) ? params.pickup[0] : params.pickup;
  const dropoff = Array.isArray(params.dropoff) ? params.dropoff[0] : params.dropoff;
  const pnr = Array.isArray(params.pnr) ? params.pnr[0] : params.pnr;
  const next = useMemo(() => nextTarget(redirect, { carId, pickup, dropoff, pnr }), [carId, dropoff, pickup, pnr, redirect]);
  const initialized = useAuthStore((state) => state.initialized);
  const session = useAuthStore((state) => state.session);
  const signIn = useAuthStore((state) => state.signIn);
  const completeSignIn = useAuthStore((state) => state.completeSignIn);
  const navigatorReady = useNavigatorReady();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [hidden, setHidden] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [code, setCode] = useState("");

  useEffect(() => {
    if (navigatorReady && initialized && session) {
      router.replace(next);
    }
  }, [initialized, navigatorReady, next, router, session]);

  async function submit() {
    setFormError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(fieldMessages(parsed.error, ["email", "password"]));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const challenge = await signIn(parsed.data.email, parsed.data.password);
      setChallengeId(challenge.challengeId);
      setOtpMessage(challenge.message);
      setCode("");
    } catch (error) {
      setFormError(friendlyAuthError(error));
    } finally {
      setLoading(false);
    }
  }

  async function confirmCode() {
    if (!challengeId) {
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setFormError("6 haneli doğrulama kodunu yaz.");
      return;
    }
    setFormError(null);
    setLoading(true);
    try {
      await completeSignIn(challengeId, code.trim());
      router.replace(next);
    } catch (error) {
      setFormError(friendlyAuthError(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScaffold
      title={challengeId ? "Giriş doğrulaması" : "Giriş"}
      subtitle={
        challengeId
          ? "Şifren doğrulandı. Gelen 6 haneli kodu yaz."
          : "Hesabınla devam et. Rezervasyon ve arıza tercümanı oturum ister."
      }
    >
      {challengeId ? (
        <View className="gap-4">
          {otpMessage ? <Text className="font-body text-sm leading-5 text-muted">{otpMessage}</Text> : null}
          <TextField
            label="Doğrulama kodu"
            value={code}
            onChangeText={setCode}
            placeholder="6 haneli kod"
            keyboardType="number-pad"
            maxLength={6}
          />
          {formError ? <FormNotice>{formError}</FormNotice> : null}
          <PremiumButton label={loading ? "Doğrulanıyor…" : "Kodu onayla"} busy={loading} onPress={() => void confirmCode()} />
          <InlineLink
            label="Kodu yeniden iste"
            onPress={() => {
              setChallengeId(null);
              setCode("");
              setFormError(null);
            }}
          />
        </View>
      ) : (
        <>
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
            label="Şifre"
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            placeholder="Şifren"
            secureTextEntry={hidden}
            onToggleSecure={() => setHidden((value) => !value)}
            autoComplete="password"
            textContentType="password"
          />
          {formError ? <FormNotice>{formError}</FormNotice> : null}
          <PremiumButton label={loading ? "Giriş yapılıyor…" : "Giriş yap"} busy={loading} onPress={() => void submit()} />
          <InlineLink label="Şifremi unuttum" onPress={() => router.push("/forgot-password")} />
          <InlineLink
            label="Hesabın yok mu? Kayıt ol"
            onPress={() =>
              router.push({
                pathname: "/register",
                params: {
                  ...(redirect ? { redirect } : {}),
                  ...(carId ? { carId } : {}),
                  ...(pickup ? { pickup } : {}),
                  ...(dropoff ? { dropoff } : {}),
                  ...(pnr ? { pnr } : {}),
                },
              })
            }
          />
        </>
      )}
    </AuthScaffold>
  );
}
