import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { ImagePlus, Zap, ZapOff } from "lucide-react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { colors } from "../../theme/tokens";

import { VISION_IMAGE } from "./errors";
import { parseCaptureDraft, type CaptureDraft } from "./image";

type ViewfinderProps = {
  busy: boolean;
  notice: string | null;
  onCapture: (draft: CaptureDraft) => void;
  onNotice: (message: string) => void;
};

export function Viewfinder({ busy, notice, onCapture, onNotice }: ViewfinderProps) {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [flash, setFlash] = useState<"off" | "on">("off");
  const [shooting, setShooting] = useState(false);
  const mounted = useRef(true);
  const scale = useSharedValue(1);
  const shutterStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function publish(draft: CaptureDraft | null) {
    if (!draft) {
      onNotice(VISION_IMAGE);
      return;
    }
    onCapture(draft);
  }

  async function shoot() {
    if (busy || shooting || !cameraRef.current) {
      return;
    }
    setShooting(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 1, exif: false, skipProcessing: false });
      if (!mounted.current) {
        return;
      }
      publish(
        parseCaptureDraft({
          uri: photo?.uri,
          width: photo?.width,
          height: photo?.height,
          mimeType: "image/jpeg",
        }),
      );
    } catch {
      if (mounted.current) {
        onNotice(VISION_IMAGE);
      }
    } finally {
      if (mounted.current) {
        setShooting(false);
      }
    }
  }

  async function pickFromLibrary() {
    if (busy || shooting) {
      return;
    }
    setShooting(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        quality: 1,
        exif: false,
        allowsMultipleSelection: false,
      });
      if (!mounted.current || result.canceled) {
        return;
      }
      const asset = result.assets[0];
      publish(
        parseCaptureDraft({
          uri: asset?.uri,
          width: asset?.width,
          height: asset?.height,
          mimeType: asset?.mimeType,
          fileSize: asset?.fileSize,
        }),
      );
    } catch {
      if (mounted.current) {
        onNotice(VISION_IMAGE);
      }
    } finally {
      if (mounted.current) {
        setShooting(false);
      }
    }
  }

  const locked = busy || shooting;
  const granted = permission?.granted === true;

  return (
    <View className="min-h-0 flex-1 gap-4">
      <View className="min-h-0 flex-1 overflow-hidden rounded-3xl border border-slate-800 bg-surface">
        {granted ? (
          <CameraView ref={cameraRef} facing="back" flash={flash} mode="picture" style={{ flex: 1 }} animateShutter />
        ) : (
          <View className="flex-1 items-center justify-center gap-4 px-6">
            <Text className="text-center font-body text-base leading-6 text-muted">
              {permission == null
                ? "Kamera hazırlanıyor."
                : "Kamera izni kapalı. İzni açarsan ikaz ışığını kadraja alabilirsin. Galeriden de seçebilirsin."}
            </Text>
            {permission != null ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void requestPermission()}
                className="items-center rounded-2xl bg-accent px-4 py-4 hover:bg-accentHover"
              >
                <Text className="font-heading-semibold text-base text-onAccent">Kamerayı aç</Text>
              </Pressable>
            ) : null}
          </View>
        )}
        <View pointerEvents="none" className="absolute inset-0">
          <View className="absolute left-6 top-6 h-10 w-10 border-l-2 border-t-2 border-secondary" />
          <View className="absolute right-6 top-6 h-10 w-10 border-r-2 border-t-2 border-secondary" />
          <View className="absolute bottom-16 left-6 h-10 w-10 border-b-2 border-l-2 border-secondary" />
          <View className="absolute bottom-16 right-6 h-10 w-10 border-b-2 border-r-2 border-secondary" />
          <View className="absolute left-6 right-6 top-6 items-center">
            <View className="rounded-full bg-background px-4 py-2">
              <Text className="font-body-medium text-sm text-ink">İkaz ışığını çerçevenin ortasına getir</Text>
            </View>
          </View>
        </View>
        {granted ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={flash === "on" ? "Flaşı kapat" : "Flaşı aç"}
            disabled={locked}
            onPress={() => setFlash((current) => (current === "on" ? "off" : "on"))}
            className={`absolute right-4 top-16 h-12 w-12 items-center justify-center rounded-full border border-slate-800 ${flash === "on" ? "bg-secondary" : "bg-surface"}`}
          >
            {flash === "on" ? (
              <Zap color={colors.onSecondary} size={18} strokeWidth={1.75} />
            ) : (
              <ZapOff color={colors.ink} size={18} strokeWidth={1.75} />
            )}
          </Pressable>
        ) : null}
      </View>

      {notice ? <Text className="font-body text-sm leading-5 text-muted">{notice}</Text> : null}

      <View className="flex-row items-center justify-between px-4">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Galeriden seç"
          disabled={locked}
          onPress={() => void pickFromLibrary()}
          className="h-12 w-12 items-center justify-center rounded-full border border-slate-800 bg-surface"
        >
          <ImagePlus color={colors.ink} size={20} strokeWidth={1.75} />
        </Pressable>
        <Animated.View style={shutterStyle}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fotoğraf çek"
            disabled={locked || !granted}
            onPress={() => void shoot()}
            onPressIn={() => {
              scale.value = withTiming(0.94, { duration: 90 });
            }}
            onPressOut={() => {
              scale.value = withTiming(1, { duration: 140 });
            }}
            className="h-20 w-20 items-center justify-center rounded-full border-2 border-accent"
          >
            <View className={`h-14 w-14 rounded-full ${locked || !granted ? "bg-slate-700" : "bg-accent"}`} />
          </Pressable>
        </Animated.View>
        <View className="h-12 w-12" />
      </View>
    </View>
  );
}
