import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft, CreditCard } from "lucide-react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { PremiumButton } from "../../components/ui/PremiumButton";
import { SupabaseConfigError } from "../../services/supabase";
import { colors } from "../../theme/tokens";
import { RequireAuth } from "../auth/RequireAuth";
import { startAccountOtp, verifyAccountOtp, type OtpChallenge } from "../auth/otp";
import { useAuthStore } from "../auth/store";
import { TextField } from "../../components/ui/TextField";
import { AVAILABILITY_ERROR, fetchBusyWindows } from "../booking/api";
import { formatMoney, priceQuote } from "../booking/pricing";
import type { BusyWindow } from "../booking/schedule";
import { CAR_DETAIL_ERROR, CAR_DETAIL_MISSING, fetchCarDetail } from "../cars/api";
import { parseCarId } from "../cars/ids";
import type { CarDetail } from "../cars/types";

import { localIsoDate } from "../account/profile";

import { createBooking, fetchDriver, previewCoupon } from "./api";
import { CheckoutSkeleton, CheckoutSummary } from "./CheckoutSummary";
import { licenseAllowsRental, type DriverProfile } from "./driver";
import { BOOKING_ADDRESS, BOOKING_LICENSE, BOOKING_RENTAL_CONSENT, BOOKING_SAVE_ERROR, DRIVER_ERROR, SCHEDULE_MISMATCH, isFriendlyCheckoutError } from "./errors";
import { ExtraPackages } from "./ExtraPackages";
import { EMPTY_EXTRAS, applyCoupon, quoteWithExtras, toggleExtra, type ExtraSelection } from "./extras";
import { RentalTermsCard } from "../rental/RentalTermsCard";
import { FulfillmentChoice } from "./FulfillmentChoice";
import { fulfillmentIssue, type FulfillmentMode } from "./fulfillment";
import { ChargeBreakdown } from "./PaymentFields";
import { parseInstant, windowIssue } from "./present";
import { ConsentCheck, LegalTextLink } from "../legal/ConsentCheck";
import { legalPath } from "../legal/documents";
import { IyzicoCheckout } from "./IyzicoCheckout";
import { initializeIyzicoCheckout } from "./iyzico";

const CHECKOUT_LOAD_ERROR = "Özet şu an alınamadı. Bağlantını kontrol edip yeniden dene.";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; car: CarDetail; driver: DriverProfile | null; windows: BusyWindow[] }
  | { status: "missing"; message: string }
  | { status: "error"; message: string };

function readParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function loadFailure(error: unknown): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (
    error instanceof Error &&
    (isFriendlyCheckoutError(error.message) || error.message === AVAILABILITY_ERROR || error.message === CAR_DETAIL_ERROR || error.message === DRIVER_ERROR)
  ) {
    return error.message;
  }
  return CHECKOUT_LOAD_ERROR;
}

function actionFailure(error: unknown): string {
  if (error instanceof SupabaseConfigError) {
    return error.message;
  }
  if (
    error instanceof Error &&
    (isFriendlyCheckoutError(error.message) || error.message === AVAILABILITY_ERROR || /[çğıöşüı]/i.test(error.message))
  ) {
    return error.message;
  }
  return BOOKING_SAVE_ERROR;
}

export default function CheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const email = useAuthStore((state) => state.user?.email ?? null);
  const params = useLocalSearchParams<{ carId?: string | string[]; pickup?: string | string[]; dropoff?: string | string[] }>();
  const carId = parseCarId(readParam(params.carId));
  const pickupIso = readParam(params.pickup);
  const dropoffIso = readParam(params.dropoff);
  const pickup = parseInstant(pickupIso);
  const dropoff = parseInstant(dropoffIso);
  const tripReady = Boolean(carId && pickup && dropoff && dropoff.getTime() > pickup.getTime());
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<LoadState>({ status: "loading" });
  const [now, setNow] = useState(() => new Date());
  const [extras, setExtras] = useState<ExtraSelection>(EMPTY_EXTRAS);
  const [fulfillment, setFulfillment] = useState<FulfillmentMode>("pickup");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [addressError, setAddressError] = useState("");
  const [rentalAccepted, setRentalAccepted] = useState(false);
  const [checkoutForm, setCheckoutForm] = useState<string | null>(null);
  const [pendingBookingId, setPendingBookingId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [hold, setHold] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState<OtpChallenge | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponLabel, setCouponLabel] = useState("");
  const [couponError, setCouponError] = useState("");

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setExtras(EMPTY_EXTRAS);
    setFulfillment("pickup");
    setDeliveryAddress("");
    setAddressError("");
    setRentalAccepted(false);
    setCheckoutForm(null);
    setPendingBookingId(null);
    setErrors({});
    setFormError(null);
    setHold(null);
    setOtp(null);
    setOtpCode("");
    setCouponCode("");
    setCouponDiscount(0);
    setCouponLabel("");
    setCouponError("");
  }, [carId, dropoffIso, pickupIso]);

  useEffect(() => {
    if (!tripReady || !carId) {
      setLoad({ status: "missing", message: "Özet için önce alış ve teslim saatini seç." });
      return;
    }

    const controller = new AbortController();
    setLoad({ status: "loading" });
    Promise.all([fetchCarDetail(carId, controller.signal), fetchBusyWindows(carId, controller.signal), fetchDriver(controller.signal)])
      .then(([car, windows, driver]) => {
        if (controller.signal.aborted) {
          return;
        }
        if (!car) {
          setLoad({ status: "missing", message: CAR_DETAIL_MISSING });
          return;
        }
        setLoad({ status: "ready", car, windows, driver });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof Error && error.name === "AbortError")) {
          return;
        }
        setLoad({ status: "error", message: loadFailure(error) });
      });

    return () => controller.abort();
  }, [attempt, carId, dropoffIso, pickupIso, tripReady]);

  const quote = load.status === "ready" && pickup && dropoff ? priceQuote(load.car.dailyPrice, pickup, dropoff) : null;
  const charge = quote ? quoteWithExtras(quote, extras, fulfillment === "delivery") : null;
  const scheduleIssue = load.status === "ready" && pickup && dropoff ? windowIssue(pickup, dropoff, load.windows, now) : null;
  const licenseIssue =
    load.status === "ready" && !licenseAllowsRental(load.driver, localIsoDate(now)) ? BOOKING_LICENSE : null;
  const block = hold ?? scheduleIssue ?? licenseIssue;

  function leave() {
    if (router.canGoBack()) {
      router.back();
    } else if (carId) {
      router.replace({ pathname: "/booking", params: { carId } });
    } else {
      router.replace("/");
    }
  }

  function clearField(key: string) {
    setErrors((current) => ({ ...current, [key]: "" }));
    setFormError(null);
  }

  async function pay() {
    if (load.status !== "ready" || !pickup || !dropoff || !charge || block || busy) {
      return;
    }
    const addressIssue = fulfillmentIssue({ mode: fulfillment, address: deliveryAddress.trim() });
    if (addressIssue) {
      setAddressError(addressIssue);
      setFormError(BOOKING_ADDRESS);
      return;
    }
    if (!rentalAccepted) {
      setErrors((current) => ({ ...current, rentalTerms: BOOKING_RENTAL_CONSENT }));
      setFormError(BOOKING_RENTAL_CONSENT);
      return;
    }
    setErrors({});
    setFormError(null);
    setBusy(true);
    try {
      const latest = await fetchBusyWindows(load.car.id);
      const issue = windowIssue(pickup, dropoff, latest, new Date());
      if (issue) {
        setHold(issue);
        return;
      }
      const freshQuote = priceQuote(load.car.dailyPrice, pickup, dropoff);
      const priced = freshQuote ? quoteWithExtras(freshQuote, extras, fulfillment === "delivery") : null;
      if (!priced) {
        setFormError(BOOKING_SAVE_ERROR);
        return;
      }
      if (!licenseAllowsRental(load.driver, localIsoDate(new Date()))) {
        setFormError(BOOKING_LICENSE);
        return;
      }
      const challenge = await startAccountOtp("checkout", "email");
      setOtp(challenge);
      setOtpCode("");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }
      setFormError(actionFailure(error));
    } finally {
      setBusy(false);
    }
  }

  async function confirmPay() {
    if (load.status !== "ready" || !pickup || !dropoff || busy) {
      return;
    }
    if (!pendingBookingId && !otp) {
      return;
    }
    if (!pendingBookingId && !/^\d{6}$/.test(otpCode.trim())) {
      setFormError("6 haneli doğrulama kodunu yaz.");
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      if (pendingBookingId) {
        const form = await initializeIyzicoCheckout(pendingBookingId);
        setCheckoutForm(form);
        setOtp(null);
        setOtpCode("");
        return;
      }
      const freshQuote = priceQuote(load.car.dailyPrice, pickup, dropoff);
      const priced = freshQuote ? quoteWithExtras(freshQuote, extras, fulfillment === "delivery") : null;
      if (!priced || !otp) {
        setFormError(BOOKING_SAVE_ERROR);
        return;
      }
      const ticket = await verifyAccountOtp("checkout", otp.challengeId, otpCode.trim());
      const payable = applyCoupon(priced, couponDiscount);
      const saved = await createBooking(
            {
              carId: load.car.id,
              startsAt: pickup.toISOString(),
              endsAt: dropoff.toISOString(),
              totalAmount: payable.total,
              fulfillment,
              deliveryAddress: fulfillment === "delivery" ? deliveryAddress.trim() : null,
            },
            extras,
            ticket,
            couponDiscount > 0 ? couponCode : null,
          );
      setPendingBookingId(saved.id);
      const form = await initializeIyzicoCheckout(saved.id);
      setCheckoutForm(form);
      setOtp(null);
      setOtpCode("");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }
      setFormError(actionFailure(error));
    } finally {
      setBusy(false);
    }
  }

  let body: ReactNode;
  if (!tripReady || !pickup || !dropoff || load.status === "missing" || load.status === "error") {
    const message = load.status === "missing" || load.status === "error" ? load.message : "Özet için önce alış ve teslim saatini seç.";
    body = (
      <GlassCard>
        <View className="gap-4">
          <Text className="font-body text-base leading-6 text-muted">{message}</Text>
          {load.status === "error" ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setAttempt((value) => value + 1)}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Yeniden dene</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" onPress={leave} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
              <Text className="font-body-medium text-base text-ink">Tarihlere dön</Text>
            </Pressable>
          )}
        </View>
      </GlassCard>
    );
  } else if (load.status !== "ready") {
    body = <CheckoutSkeleton />;
  } else {
    body = (
      <View className="gap-4">
        <CheckoutSummary car={load.car} pickup={pickup} dropoff={dropoff} driver={load.driver} email={email} />
        <FulfillmentChoice
          mode={fulfillment}
          address={deliveryAddress}
          error={addressError}
          disabled={busy || Boolean(block)}
          onMode={(next) => {
            setFulfillment(next);
            setAddressError("");
            setFormError(null);
          }}
          onAddress={(value) => {
            setDeliveryAddress(value);
            setAddressError("");
            setFormError(null);
          }}
        />
        <ExtraPackages
          selection={extras}
          disabled={busy || Boolean(block)}
          onToggle={(id) => {
            setExtras((current) => toggleExtra(current, id));
            setFormError(null);
          }}
        />
        {load.status === "ready" ? <RentalTermsCard dailyPrice={load.car.dailyPrice} category={load.car.category} /> : null}
        <GlassCard>
          <View className="gap-3">
            <Text className="font-heading text-xl text-ink">İndirim kuponu</Text>
            <TextField
              label="Kupon kodu"
              value={couponCode}
              onChangeText={(value) => {
                setCouponCode(value.toUpperCase());
                setCouponDiscount(0);
                setCouponLabel("");
                setCouponError("");
              }}
              placeholder="YAZ2026"
              autoCapitalize="characters"
              maxLength={16}
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy || !charge || couponCode.trim().length < 4}
              onPress={() => {
                if (!charge) {
                  return;
                }
                setBusy(true);
                setCouponError("");
                previewCoupon(couponCode, charge.rental)
                  .then((offer) => {
                    setCouponDiscount(offer.discount);
                    setCouponLabel(offer.label);
                  })
                  .catch((error: unknown) => {
                    setCouponDiscount(0);
                    setCouponLabel("");
                    setCouponError(error instanceof Error ? error.message : "Bu kupon kodu geçerli değil ya da süresi dolmuş.");
                  })
                  .finally(() => setBusy(false));
              }}
              className="items-center rounded-2xl border border-slate-800 px-4 py-4"
            >
              <Text className="font-body-medium text-base text-ink">Kuponu uygula</Text>
            </Pressable>
            {couponLabel && couponDiscount > 0 ? (
              <Text className="font-body text-sm leading-5 text-ink">{couponLabel} uygulandı.</Text>
            ) : null}
            {couponError ? <Text className="font-body text-sm leading-5 text-urgency-stop">{couponError}</Text> : null}
          </View>
        </GlassCard>
        {charge ? (
          <ChargeBreakdown charge={charge} discount={couponDiscount} discountLabel={couponLabel || "Kupon"} />
        ) : (
          <Text className="font-body text-sm leading-5 text-urgency-stop">{block ?? SCHEDULE_MISMATCH}</Text>
        )}
        {checkoutForm ? <IyzicoCheckout content={checkoutForm} /> : null}
        {otp ? (
          <GlassCard>
            <View className="gap-3">
              <Text className="font-heading text-xl text-ink">Ödeme doğrulaması</Text>
              <Text className="font-body text-sm leading-5 text-muted">{otp.message}</Text>
              <TextField
                label="Doğrulama kodu"
                value={otpCode}
                onChangeText={setOtpCode}
                placeholder="6 haneli kod"
                keyboardType="number-pad"
                maxLength={6}
              />
            </View>
          </GlassCard>
        ) : null}
        <GlassCard>
          <View className="gap-3">
            <View className="gap-1">
              <Text className="font-heading text-xl text-ink">Kiralama onayı</Text>
              <Text className="font-body text-sm leading-5 text-muted">
                Rezervasyon, kiralama koşulları ve ön bilgilendirme onaylanmadan tamamlanmaz.
              </Text>
            </View>
            <ConsentCheck
              checked={rentalAccepted}
              disabled={busy || Boolean(block)}
              error={errors.rentalTerms}
              onToggle={() => {
                setRentalAccepted((value) => !value);
                clearField("rentalTerms");
              }}
            >
              <Text className="font-body text-sm leading-5 text-ink">
                Kiralama Koşulları ile Mesafeli Satış / Ön Bilgilendirme metnini okudum, onaylıyorum.
              </Text>
            </ConsentCheck>
            <LegalTextLink label="Kiralama koşullarını oku" onPress={() => router.push(legalPath("kiralama"))} />
          </View>
        </GlassCard>
      </View>
    );
  }

  const car = load.status === "ready" ? load.car : null;

  return (
    <RequireAuth>
      <SafeAreaView className="flex-1 bg-background" edges={["top"]}>
        <View className="flex-row items-center gap-2 px-4 py-2">
          <Pressable accessibilityRole="button" accessibilityLabel="Geri" onPress={leave} className="h-11 w-11 items-center justify-center rounded-full border border-slate-800">
            <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
          </Pressable>
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
              <CreditCard color={colors.muted} size={18} strokeWidth={1.75} />
              <Text className="font-heading text-2xl text-ink">Özet ve ödeme</Text>
            </View>
            <Text className="font-body text-sm text-muted">{car ? `${car.brand} ${car.model}` : "Kiralama onayı"}</Text>
          </View>
        </View>
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView className="flex-1" showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View className="gap-4 px-4 py-4">{body}</View>
          </ScrollView>
          {load.status === "ready" && charge ? (
            <View className="gap-3 border-t border-slate-800 bg-surface px-4 pt-4" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
              {block ? <Text className="font-body text-sm leading-5 text-urgency-stop">{block}</Text> : null}
              {formError ? <Text className="font-body text-sm leading-5 text-urgency-stop">{formError}</Text> : null}
              <View className="gap-1">
                <Text className="font-body text-sm text-muted">Ödenecek tutar</Text>
                <Text className="font-heading text-2xl text-secondary">{formatMoney(applyCoupon(charge, couponDiscount).total)}</Text>
              </View>
              {block ? (
                <Pressable accessibilityRole="button" onPress={leave} className="items-center rounded-2xl border border-slate-800 px-4 py-4">
                  <Text className="font-body-medium text-base text-ink">Tarihlere dön</Text>
                </Pressable>
              ) : checkoutForm ? (
                <Text className="font-body text-sm leading-5 text-muted">Ödemeyi iyzico formunda tamamla. Kart bilgisi DrivePulse'a yazılmaz.</Text>
              ) : (
                <PremiumButton
                  label={busy ? "Onaylanıyor…" : otp ? "Kodu onayla ve iyzico formunu aç" : "Ödemeyi onayla"}
                  busy={busy}
                  onPress={() => void (otp ? confirmPay() : pay())}
                />
              )}
            </View>
          ) : (
            <View style={{ height: insets.bottom }} />
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </RequireAuth>
  );
}
