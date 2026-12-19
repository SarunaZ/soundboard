import type { RefObject } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { candyShadows, type Theme } from './theme';
import { Icon } from './Icons';

type BrandHeaderProps = {
  theme: Theme;
  board: boolean;
  optionsButtonRef: RefObject<View | null>;
  onOptions: () => void;
  hidden?: boolean;
};

export function BrandHeader({ theme, board, optionsButtonRef, onOptions, hidden = false }: BrandHeaderProps) {
  const { width } = useWindowDimensions();
  const compactPhone = width <= 365;
  const gutter = compactPhone ? 12 : 16;
  const logoWidth = Math.min(268, width - gutter * 2 - 44 - (compactPhone ? 6 : 10));
  if (hidden) return null;
  return <View style={[styles.row, { marginTop: board ? 12 : 16, marginBottom: board ? 12 : 20 }]}>
    <Image source={require('../../assets/stimyz/stimmyz-waves.png')} accessibilityLabel="Stimmyz"
      resizeMode="contain" style={{ width: logoWidth, aspectRatio: 268 / 82 }} />
    <Pressable ref={optionsButtonRef} accessibilityRole="button" accessibilityLabel="App options" onPress={onOptions}
      style={({ pressed }) => [styles.optionsButton, {
        backgroundColor: theme.surface, borderColor: theme.border,
        boxShadow: pressed ? candyShadows(theme).pressed : candyShadows(theme).circle,
        transform: [{ translateY: pressed ? 2 : 0 }],
      }]}>
      <Icon name="more" size={28} color={theme.text} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  optionsButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
