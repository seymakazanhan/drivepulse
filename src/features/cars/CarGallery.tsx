import { useEffect, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { Car } from "lucide-react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";

import { colors } from "../../theme/tokens";

const GALLERY_HEIGHT = 320;

function Dot({ index, scrollX, pageWidth }: { index: number; scrollX: SharedValue<number>; pageWidth: number }) {
  const style = useAnimatedStyle(() => {
    const points = [(index - 1) * pageWidth, index * pageWidth, (index + 1) * pageWidth];
    return {
      width: interpolate(scrollX.value, points, [6, 18, 6], Extrapolation.CLAMP),
      opacity: interpolate(scrollX.value, points, [0.35, 1, 0.35], Extrapolation.CLAMP),
    };
  });

  return <Animated.View style={style} className="h-1.5 rounded-full bg-secondary" />;
}

function Slide({ uri, width, label, priority }: { uri: string; width: number; label: string; priority: "high" | "normal" }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  if (failed) {
    return (
      <View className="items-center justify-center bg-background" style={{ width, height: GALLERY_HEIGHT }}>
        <Car color={colors.muted} size={36} strokeWidth={1.5} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri }}
      style={{ width, height: GALLERY_HEIGHT }}
      contentFit="cover"
      cachePolicy="memory-disk"
      recyclingKey={uri}
      transition={180}
      priority={priority}
      accessibilityLabel={label}
      onError={() => setFailed(true)}
    />
  );
}

export function CarGallery({ carId, images, title }: { carId: string; images: string[]; title: string }) {
  const [pageWidth, setPageWidth] = useState(0);
  const [page, setPage] = useState(0);
  const scrollX = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;
    },
  });

  useEffect(() => {
    setPage(0);
    scrollX.value = 0;
  }, [carId, scrollX]);

  function settle(offsetX: number) {
    if (pageWidth <= 0 || images.length === 0) {
      return;
    }
    const next = Math.min(images.length - 1, Math.max(0, Math.round(offsetX / pageWidth)));
    setPage(next);
  }

  return (
    <View
      className="h-80 bg-background"
      onLayout={(event) => {
        const next = Math.round(event.nativeEvent.layout.width);
        setPageWidth((current) => (current === next ? current : next));
      }}
    >
      {images.length === 0 || pageWidth === 0 ? (
        <View className="h-80 items-center justify-center">
          <Car color={colors.muted} size={36} strokeWidth={1.5} />
        </View>
      ) : (
        <Animated.ScrollView
          horizontal
          pagingEnabled
          bounces
          decelerationRate="fast"
          disableIntervalMomentum
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          snapToInterval={pageWidth}
          snapToAlignment="start"
          onScroll={onScroll}
          onMomentumScrollEnd={(event) => settle(event.nativeEvent.contentOffset.x)}
          onScrollEndDrag={(event) => settle(event.nativeEvent.contentOffset.x)}
          style={{ width: pageWidth, height: GALLERY_HEIGHT }}
        >
          {images.map((uri, index) => (
            <Slide
              key={`${carId}-${uri}`}
              uri={uri}
              width={pageWidth}
              label={`${title}, fotoğraf ${index + 1}`}
              priority={index === 0 ? "high" : "normal"}
            />
          ))}
        </Animated.ScrollView>
      )}
      {images.length > 1 && pageWidth > 0 ? (
        <View
          className="absolute bottom-4 left-0 right-0 flex-row items-center justify-center gap-2"
          accessibilityLabel={`Fotoğraf ${page + 1} / ${images.length}`}
        >
          {images.map((uri, index) => (
            <Dot key={`${uri}-dot`} index={index} scrollX={scrollX} pageWidth={pageWidth} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
