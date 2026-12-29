import { Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { Camera, ImagePlus, X } from "lucide-react-native";

import { colors } from "../../theme/tokens";

import { LISTING_PHOTO_MAX } from "./photos";

export function PhotoStrip({
  urls,
  busy,
  error,
  onPickLibrary,
  onTakePhoto,
  onRemove,
}: {
  urls: string[];
  busy?: boolean;
  error?: string | null;
  onPickLibrary: () => void;
  onTakePhoto: () => void;
  onRemove: (index: number) => void;
}) {
  return (
    <View className="gap-3">
      <Text className="font-body-medium text-sm text-ink">Araç fotoğrafları</Text>
      <Text className="font-body text-sm leading-5 text-muted">En fazla {LISTING_PHOTO_MAX} kare. İlk fotoğraf listede kapak olur.</Text>
      <View className="flex-row flex-wrap gap-2">
        {urls.map((uri, index) => (
          <View key={`${index}-${uri.slice(0, 24)}`} className="h-24 w-24 overflow-hidden rounded-2xl border border-slate-800 bg-background">
            <Image
              source={{ uri }}
              style={{ width: 96, height: 96 }}
              contentFit="cover"
              cachePolicy="memory-disk"
              accessibilityLabel={`Araç fotoğrafı ${index + 1}`}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fotoğrafı kaldır"
              disabled={busy}
              onPress={() => onRemove(index)}
              className="absolute right-1 top-1 h-7 w-7 items-center justify-center rounded-full bg-background"
            >
              <X color={colors.ink} size={14} strokeWidth={1.75} />
            </Pressable>
          </View>
        ))}
      </View>
      {urls.length < LISTING_PHOTO_MAX ? (
        <View className="flex-row gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Galeriden araç fotoğrafı seç"
            disabled={busy}
            onPress={onPickLibrary}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-3 py-3"
          >
            <ImagePlus color={colors.ink} size={18} strokeWidth={1.75} />
            <Text className="font-body-medium text-sm text-ink">Galeriden seç</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Araç fotoğrafı çek"
            disabled={busy}
            onPress={onTakePhoto}
            className="flex-1 flex-row items-center justify-center gap-2 rounded-2xl border border-slate-800 px-3 py-3"
          >
            <Camera color={colors.ink} size={18} strokeWidth={1.75} />
            <Text className="font-body-medium text-sm text-ink">Fotoğraf çek</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? <Text className="font-body text-sm leading-5 text-urgency-stop">{error}</Text> : null}
    </View>
  );
}
