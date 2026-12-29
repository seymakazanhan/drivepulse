import { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { PremiumButton } from "../src/components/ui/PremiumButton";
import { FormNotice, InlineLink, TextField } from "../src/components/ui/TextField";
import { AuthScaffold } from "../src/features/auth/AuthScaffold";
import { EMAIL_CONFIRM_NOTICE } from "../src/features/auth/api";
import { friendlyAuthError } from "../src/features/auth/errors";
import { nextTarget } from "../src/features/auth/redirect";
import { useNavigatorReady } from "../src/features/auth/useNavigatorReady";
import { fieldMessages, registerSchema } from "../src/features/auth/schemas";
import { useAuthStore } from "../src/features/auth/store";
import { ConsentCheck, LegalTextLink } from "../src/features/legal/ConsentCheck";
import { legalPath } from "../src/features/legal/documents";

export default function RegisterScreen() {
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
  const signUp = useAuthStore((state) => state.signUp);
  const navigatorReady = useNavigatorReady();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [hidden, setHidden] = useState(true);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [marketingAccepted, setMarketingAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (navigatorReady && initialized && session) {
      router.replace(next);
    }
  }, [initialized, navigatorReady, next, router, session]);

  async function submit() {
    setFormError(null);
    setNotice(null);
    const parsed = registerSchema.safeParse({ fullName, email, phone, password, legalAccepted, marketingAccepted });
    if (!parsed.success) {
      setErrors(fieldMessages(parsed.error, ["fullName", "email", "phone", "password", "legalAccepted", "marketingAccepted"]));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const result = await signUp(parsed.data);
      if (result.needsEmailConfirm) {
        setNotice(EMAIL_CONFIRM_NOTICE);
        return;
      }
      router.replace(next);
    } catch (error) {
      setFormError(friendlyAuthError(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScaffold title="Kayıt ol" subtitle="Birkaç bilgi yeter. Hesabın açılınca profilin de oluşur.">
      <TextField
        label="Ad soyad"
        value={fullName}
        onChangeText={setFullName}
        error={errors.fullName}
        placeholder="Adın ve soyadın"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
      />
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
        label="Telefon"
        value={phone}
        onChangeText={setPhone}
        error={errors.phone}
        placeholder="05xx xxx xx xx"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
      />
      <TextField
        label="Şifre"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        placeholder="En az 8 karakter"
        secureTextEntry={hidden}
        onToggleSecure={() => setHidden((value) => !value)}
        autoComplete="password"
        textContentType="newPassword"
      />
      <Text className="font-body text-sm leading-5 text-muted">
        Şifrede büyük harf, küçük harf ve rakam birlikte olmalı.
      </Text>
      <ConsentCheck
        checked={legalAccepted}
        disabled={loading}
        error={errors.legalAccepted}
        onToggle={() => {
          setLegalAccepted((value) => !value);
          setErrors((current) => ({ ...current, legalAccepted: "" }));
        }}
      >
        <Text className="font-body text-sm leading-5 text-ink">
          KVKK Aydınlatma Metni’ni ve Üyelik Sözleşmesi’ni okudum, onaylıyorum.
        </Text>
      </ConsentCheck>
      <View className="flex-row flex-wrap gap-x-4">
        <LegalTextLink label="Aydınlatma metnini oku" onPress={() => router.push(legalPath("kvkk"))} />
        <LegalTextLink label="Üyelik sözleşmesini oku" onPress={() => router.push(legalPath("uyelik"))} />
      </View>
      <ConsentCheck
        checked={marketingAccepted}
        disabled={loading}
        onToggle={() => setMarketingAccepted((value) => !value)}
      >
        <Text className="font-body text-sm leading-5 text-ink">
          Kampanya ve pazarlama iletileri için açık rıza veriyorum. Bu kutu isteğe bağlıdır.
        </Text>
      </ConsentCheck>
      <LegalTextLink label="Açık rıza metnini oku" onPress={() => router.push(legalPath("acik-riza"))} />
      {formError ? <FormNotice>{formError}</FormNotice> : null}
      {notice ? <Text className="font-body text-sm leading-5 text-ink">{notice}</Text> : null}
      <PremiumButton label={loading ? "Hesap açılıyor…" : "Kayıt ol"} busy={loading} onPress={() => void submit()} />
      <InlineLink
        label="Hesabın var mı? Giriş yap"
        onPress={() =>
          router.push({
            pathname: "/login",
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
    </AuthScaffold>
  );
}
