import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { candyShadows, type Theme } from './theme';
import { mixHex } from './contrast';

export function ActionButton({ label, onPress, theme, variant = 'secondary', disabled = false, icon, buttonStyle, textStyle }: {
  label: string; onPress: () => void; theme: Theme; variant?: 'primary' | 'recording' | 'secondary' | 'quiet' | 'danger'; disabled?: boolean; icon?: string | ReactNode; buttonStyle?: object; textStyle?: object;
}) {
  const primary = variant === 'primary' || variant === 'recording';
  const primaryFill = disabled ? mixHex(theme.actionFill, theme.background, 0.65) : theme.actionFill;
  const backgroundColor = variant === 'danger' ? theme.danger : variant === 'quiet' ? 'transparent' : theme.raised;
  const color = variant === 'danger' ? '#FFFFFF' : primary ? theme.accentInk : theme.text;
  const shadows = candyShadows(theme);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [
      styles.button,
      variant === 'recording' && styles.recording,
      {
        boxShadow: variant === 'quiet' ? undefined : pressed ? shadows.pressed : primary && !disabled ? shadows.primary : shadows.control,
        transform: pressed ? [{ translateY: 2 }] : undefined,
        borderWidth: primary ? 0 : 1,
        backgroundColor: primary ? primaryFill : backgroundColor,
        borderColor: variant === 'quiet' ? 'transparent' : theme.border,
        opacity: disabled && !primary ? 0.65 : 1,
      },
      buttonStyle,
    ]}>
    {typeof icon === 'string' ? <Text style={[styles.buttonIcon, { color }]}>{icon}</Text> : icon ?? null}
    <Text style={[styles.buttonText, primary && styles.primaryLabel, { color }, textStyle]}>{label}</Text>
  </Pressable>;
}

export function Panel({ theme, children, style }: PropsWithChildren<{ theme: Theme; style?: object }>) {
  return <View style={[styles.panel, { backgroundColor: theme.surface, borderColor: theme.border, boxShadow: candyShadows(theme).panel }, style]}>{children}</View>;
}

export function GradientFill({ colors, vertical = false, angle }: { colors: [string, string]; vertical?: boolean; angle?: number }) {
  const direction = angle === undefined ? vertical ? '180deg' : '90deg' : `${angle}deg`;
  return <View pointerEvents="none" style={[styles.gradientFill, { backgroundColor: colors[0], experimental_backgroundImage: `linear-gradient(${direction}, ${colors[0]} 0%, ${colors[1]} 100%)` }]} />;
}

export function Heading({ title, subtitle, theme, trailing }: { title: string; subtitle?: string; theme: Theme; trailing?: ReactNode }) {
  return <View style={styles.headingRow}><View style={styles.headingText}><Text style={[styles.heading, { color: theme.text }]}>{title}</Text>
    {subtitle ? <Text style={[styles.subtitle, { color: theme.muted }]}>{subtitle}</Text> : null}</View>{trailing}</View>;
}

const styles = StyleSheet.create({
  button: { minHeight: 48, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, recording: { minHeight: 48 }, gradientFill: { position: 'absolute', top: 2, right: 2, bottom: 2, left: 2, borderRadius: 18, overflow: 'hidden' },
  primaryLabel: { fontFamily: 'sans-serif-black', fontWeight: 'normal', letterSpacing: 0.3 },
  buttonIcon: { fontSize: 17, fontWeight: '700' }, buttonText: { flexShrink: 1, textAlign: 'center', fontSize: 14, fontWeight: '700' },
  panel: { borderRadius: 22, borderWidth: 1, padding: 16 }, headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headingText: { flex: 1 }, heading: { fontSize: 24, fontWeight: '800' }, subtitle: { marginTop: 4, fontSize: 14, lineHeight: 20 },
});
