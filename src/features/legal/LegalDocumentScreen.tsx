import { Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";
import { colors } from "../../theme/tokens";

import { LEGAL_VERSION, legalBySlug } from "./documents";

function readSlug(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function LegalDocumentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ slug?: string | string[] }>();
  const document = legalBySlug(readSlug(params.slug));

  function leave() {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/legal");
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
          <Text className="font-heading text-2xl text-ink">{document?.title ?? "Yasal metin"}</Text>
          <Text className="font-body text-sm text-muted">Sürüm {LEGAL_VERSION}</Text>
        </View>
      </View>
      <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
        <View className="gap-4 px-4 py-4">
          {!document ? (
            <GlassCard>
              <View className="gap-4">
                <Text className="font-body text-base leading-6 text-muted">Bu yasal metin bulunamadı. Listeye dönüp yeniden seç.</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.replace("/legal")}
                  className="items-center rounded-2xl border border-slate-800 px-4 py-4"
                >
                  <Text className="font-body-medium text-base text-ink">Yasal metinlere dön</Text>
                </Pressable>
              </View>
            </GlassCard>
          ) : (
            document.sections.map((section) => (
              <GlassCard key={section.heading}>
                <View className="gap-2">
                  <Text className="font-heading text-lg text-ink">{section.heading}</Text>
                  {section.paragraphs.map((paragraph) => (
                    <Text key={paragraph} className="font-body text-sm leading-6 text-muted">
                      {paragraph}
                    </Text>
                  ))}
                </View>
              </GlassCard>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
