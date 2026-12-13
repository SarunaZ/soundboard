import type { RefObject } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { Theme } from './theme';
import { Icon } from './Icons';

type BrandHeaderProps = {
  theme: Theme;
  title?: string;
  optionsButtonRef: RefObject<View | null>;
  onOptions: () => void;
  hidden?: boolean;
};

export function BrandHeader({ theme, title, optionsButtonRef, onOptions, hidden = false }: BrandHeaderProps) {
  const { width } = useWindowDimensions();
  const compactPhone = width <= 365;
  const logoHeight = compactPhone ? 68 : 82;
  const gutter = compactPhone ? 12 : 18;
  const logoWrapWidth = Math.max(0, Math.min(268, width - gutter * 2 - 44 - (compactPhone ? 6 : 10)));
  const logoImageWidth = Math.min(logoWrapWidth, logoHeight * 2147 / 724);
  return <View style={[styles.root, hidden && styles.hidden]} collapsable={false} pointerEvents={hidden ? 'none' : 'auto'} accessibilityElementsHidden={hidden} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
    <View style={[styles.brandRow, compactPhone && styles.brandRowCompact]}>
      <View style={[styles.logoWrap, compactPhone && styles.logoWrapCompact]}>
        <Image source={require('../../assets/stimyz/stimmyz-logo-transparent.png')} accessibilityLabel="Stimmyz" resizeMode="contain" style={[styles.logo, { width: logoImageWidth, height: logoHeight, shadowColor: ['Chocolate', 'Grape', 'Nut', 'Blackberry'].includes(theme.name) ? '#000' : '#6E938B' }]} />
      </View>
      <Pressable ref={optionsButtonRef} accessibilityRole="button" accessibilityLabel="App options" onPress={onOptions} style={[styles.optionsButton, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Icon name="more" size={28} color={theme.text} />
      </Pressable>
    </View>
    {title ? <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{title}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  root: { width: '100%' },
  hidden: { display: 'none' },
  brandRow: { width: '100%', minHeight: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  logoWrap: { width: 268, height: 82, maxWidth: '100%', minWidth: 0, flexShrink: 1, position: 'relative' },
  brandRowCompact: { minHeight: 68, gap: 6 },
  logoWrapCompact: { height: 68, maxHeight: 68 },
  logo: { position: 'absolute', left: 0, top: 0, shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  optionsButton: { width: 44, height: 44, minWidth: 44, minHeight: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 19, lineHeight: 23, fontWeight: '700', includeFontPadding: false, marginTop: 2 },
});
