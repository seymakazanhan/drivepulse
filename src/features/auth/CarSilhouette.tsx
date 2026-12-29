import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { colors } from "../../theme/tokens";

export function CarSilhouette() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      <Svg width="100%" height="100%" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice">
        <Rect x="0" y="0" width="1200" height="800" fill={colors.background} />
        <Rect x="80" y="430" width="70" height="190" fill={colors.muted} opacity={0.08} />
        <Rect x="170" y="470" width="46" height="150" fill={colors.muted} opacity={0.06} />
        <Rect x="250" y="500" width="90" height="120" fill={colors.surface} />
        <Rect x="980" y="450" width="60" height="170" fill={colors.muted} opacity={0.08} />
        <Rect x="1060" y="490" width="80" height="130" fill={colors.surface} />
        <Rect x="0" y="668" width="1200" height="132" fill={colors.surface} />
        <Rect x="0" y="664" width="1200" height="2" fill={colors.secondary} opacity={0.45} />
        <Path
          d="M330 640 H410 C430 590 470 560 530 540 L610 508 C650 488 730 484 800 498 L900 528 C960 552 1010 590 1040 630 H1120"
          fill="none"
          stroke={colors.secondary}
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity={0.9}
        />
        <Path
          d="M360 640 H430 C448 600 490 572 548 556 L620 528 C658 512 730 508 792 522 L880 548 C930 568 980 600 1010 640 H1080 L1048 668 H392 Z"
          fill={colors.surface}
          stroke={colors.ink}
          strokeOpacity={0.18}
          strokeWidth={2}
        />
        <Path d="M600 536 L668 512 L790 516 L846 548 L600 560 Z" fill={colors.secondary} opacity={0.22} />
        <Circle cx="500" cy="668" r="36" fill={colors.background} stroke={colors.secondary} strokeWidth={3} />
        <Circle cx="500" cy="668" r="10" fill={colors.secondary} />
        <Circle cx="930" cy="668" r="36" fill={colors.background} stroke={colors.secondary} strokeWidth={3} />
        <Circle cx="930" cy="668" r="10" fill={colors.secondary} />
      </Svg>
    </View>
  );
}
