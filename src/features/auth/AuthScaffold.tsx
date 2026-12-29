import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { GlassCard } from "../../components/ui/GlassCard";

import { CarSilhouette } from "./CarSilhouette";

type AuthScaffoldProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
};

export function AuthScaffold({ title, subtitle, children }: AuthScaffoldProps) {
  return (
    <View className="flex-1 bg-background">
      <CarSilhouette />
      <SafeAreaView className="flex-1" edges={["top", "bottom"]}>
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="grow justify-center px-4 py-8"
          >
            <View className="mx-auto w-full max-w-md">
            <View className="relative mb-6 h-36 overflow-hidden rounded-2xl border border-slate-800">
              <CarSilhouette />
            </View>
            <View className="mb-6 gap-2">
              <Text className="font-heading text-3xl text-ink">DrivePulse</Text>
              <Text className="font-heading text-2xl text-ink">{title}</Text>
              <Text className="font-body text-base leading-6 text-muted">{subtitle}</Text>
            </View>
            <GlassCard>
              <View className="gap-4">{children}</View>
            </GlassCard>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
