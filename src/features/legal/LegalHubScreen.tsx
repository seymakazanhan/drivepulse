import { Pressable, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ChevronLeft, FileText } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { LEGAL_DOCUMENTS, LEGAL_VERSION, legalPath } from "./documents";

export function LegalHubScreen() {
  const router = useRouter();

  function leave() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["top", "bottom"]}>
      <View className="flex-row items-center gap-2 px-4 py-2">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
          onPress={leave}
          className="h-11 w-11 items-center justify-center rounded-full border border-slate-800"
        >
          <ChevronLeft color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <View className="flex-1 gap-1">
          <Text className="font-heading text-2xl text-ink">Ayarlar ve yasal metinler</Text>
          <Text className="font-body text-sm text-muted">Sürüm {LEGAL_VERSION}</Text>
        </View>
      </View>
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="gap-4 px-4 py-4">
          <GlassCard>
            <View className="gap-2">
              <Text className="font-heading text-xl text-ink">Hakkında</Text>
              <Text className="font-body text-sm leading-5 text-muted">
                DrivePulse araç kiralama, teslim seçenekleri ve AI Arıza Tercümanı sunar. KVKK Aydınlatma Metni kişisel verilerin işlenmesini, Açık Rıza Metni isteğe bağlı pazarlama iznini, Üyelik ve Kullanım Sözleşmesi hesap kurallarını, Kiralama Koşulları ise rezervasyon, ücret, teslim ve iptali açıklar. Ticaret unvanı, MERSİS, vergi numarası, açık adres ve KEP resmi kayıtlardan metinlere işlenir.
              </Text>
            </View>
          </GlassCard>
          {LEGAL_DOCUMENTS.map((document) => (
            <Pressable
              key={document.slug}
              accessibilityRole="button"
              onPress={() => router.push(legalPath(document.slug))}
            >
              <GlassCard>
                <View className="flex-row items-start gap-3">
                  <FileText color={colors.muted} size={20} strokeWidth={1.75} />
                  <View className="flex-1 gap-1">
                    <Text className="font-body-medium text-base text-ink">{document.title}</Text>
                    <Text className="font-body text-sm leading-5 text-muted">{document.summary}</Text>
                  </View>
                </View>
              </GlassCard>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
