import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Animated, { SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";

import { colors } from "../../theme/tokens";

type BottomSheetProps = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

export function BottomSheet({ visible, title, onClose, children }: BottomSheetProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View className="flex-1 justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Pencereyi kapat"
          onPress={onClose}
          className="absolute inset-0 bg-background/80"
        />
        <Animated.View
          entering={SlideInDown.duration(240)}
          className="rounded-t-3xl border border-b-0 border-slate-800 bg-surface"
        >
          <View className="items-center pt-3">
            <View className="h-1 w-10 rounded-full bg-slate-800" />
          </View>
          <View className="flex-row items-center justify-between px-4 py-4">
            <Text className="font-heading text-xl text-ink">{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Kapat"
              onPress={onClose}
              className="h-10 w-10 items-center justify-center rounded-full border border-slate-800"
            >
              <X color={colors.ink} size={18} strokeWidth={1.75} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: height * 0.72 }}
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}
          >
            <View className="gap-4 px-4">{children}</View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}
