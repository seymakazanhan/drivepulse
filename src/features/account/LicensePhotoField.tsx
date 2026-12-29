import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { Camera, ImagePlus } from "lucide-react-native";

import { colors } from "../../theme/tokens";

type LicensePhotoFieldProps = {
  previewUri: string | null;
  error?: string;
  busy?: boolean;
  onPickLibrary: () => void;
  onTakePhoto: () => void;
};

export function LicensePhotoField({ previewUri, error, busy = false, onPickLibrary, onTakePhoto }: LicensePhotoFieldProps) {
  return (
    <View className="gap-3">
      <Text className="font-body-medium text-sm text-ink">Ehliyet fotoğrafı</Text>
      <Text className="font-body text-sm leading-5 text-muted">
        Ön yüzü net çek. Yönetici seri numarası, tarih ve fotoğrafı karşılaştırarak inceler.
      </Text>
      <View className="h-44 items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-background">
        {previewUri ? (
          <Image
            source={{ uri: previewUri }}
            style={{ width: "100%", height: 176 }}
            contentFit="contain"
            cachePolicy="memory-disk"
            accessibilityLabel="Yüklenen ehliyet fotoğrafı"
          />
        ) : (
          <Text className="px-4 text-center font-body text-sm text-muted">Henüz ehliyet fotoğrafı yok.</Text>
        )}
      </View>
      <View className="flex-row gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Galeriden ehliyet seç"
          disabled={busy}
          onPress={onPickLibrary}
          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-3 py-3"
        >
          <ImagePlus color={colors.ink} size={18} strokeWidth={1.75} />
          <Text className="font-body-medium text-sm text-ink">Galeriden seç</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ehliyet fotoğrafı çek"
          disabled={busy}
          onPress={onTakePhoto}
          className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-3 py-3"
        >
          <Camera color={colors.ink} size={18} strokeWidth={1.75} />
          <Text className="font-body-medium text-sm text-ink">Fotoğraf çek</Text>
        </Pressable>
      </View>
      {error ? <Text className="font-body text-sm leading-5 text-urgency-stop">{error}</Text> : null}
    </View>
  );
}
