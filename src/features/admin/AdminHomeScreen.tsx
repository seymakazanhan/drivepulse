import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { CalendarRange, Car, ChevronLeft, CircleHelp, ClipboardCheck, History, IdCard, LifeBuoy, Users } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { fetchOwnRole } from "./api";
import { adminHref } from "./path";
import { isSuperAdminRole } from "./roles";

const SUPER_LINKS = [
  { href: adminHref("cars"), label: "Filo", detail: "Araç ekle, güncelle, listeden kaldır", icon: Car },
  { href: adminHref("listings"), label: "İlan onayı", detail: "Araç sahiplerinin gönderdiği ilanları incele", icon: ClipboardCheck },
  { href: adminHref("licenses"), label: "Ehliyet onayı", detail: "Fotoğrafı, seri numarasını ve tarihi karşılaştır", icon: IdCard },
  { href: adminHref("support"), label: "Destek kutusu", detail: "Gelen raporları yanıtla ve kapat", icon: LifeBuoy },
  { href: adminHref("faq"), label: "Sık sorulanlar", detail: "AI ve kiralama sorularını topla, SSS'ye ekle", icon: CircleHelp },
  { href: adminHref("users"), label: "Kullanıcılar", detail: "Profil ve ehliyet durumunu gör", icon: Users },
  { href: adminHref("bookings"), label: "Rezervasyonlar", detail: "Tüm kiralamaları izle ve tamamla", icon: CalendarRange },
  { href: adminHref("audit"), label: "İşlem kayıtları", detail: "Fiyat, iptal, durum ve ehliyet değişikliklerini izle", icon: History },
] as const;

const STAFF_LINKS = [
  { href: adminHref("licenses"), label: "Ehliyet onayı", detail: "Fotoğrafı, seri numarasını ve tarihi görüntüle", icon: IdCard },
  { href: adminHref("bookings"), label: "Rezervasyonlar", detail: "Tüm kiralamaları izle", icon: CalendarRange },
] as const;

export function AdminHomeScreen() {
  const router = useRouter();
  const [superAdmin, setSuperAdmin] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnRole(controller.signal)
      .then((role) => {
        if (!controller.signal.aborted) {
          setSuperAdmin(isSuperAdminRole(role));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSuperAdmin(false);
        }
      });
    return () => controller.abort();
  }, []);

  const links = superAdmin ? SUPER_LINKS : STAFF_LINKS;

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-3 px-4 pb-4 pt-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          onPress={() => router.replace("/")}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">Yönetim</Text>
          <Text className="font-body text-sm text-muted">
            {superAdmin ? "Filo, ilan, ehliyet, destek ve kayıtlar bu alandan yürür" : "Rezervasyon ve ehliyet kayıtlarını görüntüle"}
          </Text>
        </View>
      </View>
      <View className="gap-3 px-4">
        {links.map((item) => {
          const Icon = item.icon;
          return (
            <Pressable key={item.href} accessibilityRole="button" onPress={() => router.push(item.href)}>
              <GlassCard>
                <View className="flex-row items-center gap-3">
                  <Icon color={colors.muted} size={20} strokeWidth={1.75} />
                  <View className="flex-1 gap-1">
                    <Text className="font-heading text-lg text-ink">{item.label}</Text>
                    <Text className="font-body text-sm text-muted">{item.detail}</Text>
                  </View>
                </View>
              </GlassCard>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
