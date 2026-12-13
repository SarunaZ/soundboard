import { StyleSheet, View, type ViewStyle } from 'react-native';
import { PAD_GRADIENTS, type PadGradientStops } from '../data/padColors';

export { PAD_GRADIENTS, padGradientStops } from '../data/padColors';
export type { PadGradientStops } from '../data/padColors';

const vividAngles = [155, 145, 150, 155, 150, 155, 150, 155, 155, 150, 155, 150, 155, 155, 150];
const angleByStartColor = new Map(vividAngles.map((angle, index) => [PAD_GRADIENTS[index]![0], angle] as const));

export function PadGradient({ colors, style, vertical = false }: { colors: PadGradientStops; style?: ViewStyle; vertical?: boolean }) {
  const angle = vertical ? 180 : angleByStartColor.get(colors[0].toLowerCase()) ?? 150;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors[0], experimental_backgroundImage: `linear-gradient(${angle}deg, ${colors[0]} 0%, ${colors[1]} 100%)` }, style]} />;
}
