import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { isDeviceAudioCaptureSupported } from '../media/deviceAudioCapture';
import { ActionButton, GradientFill } from './controls';
import { Icon } from './Icons';
import type { Theme } from './theme';

export type AddSoundAction = 'file' | 'record' | 'device-audio';

function mixHex(foreground: string, background: string, amount: number): string {
  const front = foreground.match(/^#([\da-f]{6})$/i)?.[1];
  const back = background.match(/^#([\da-f]{6})$/i)?.[1];
  if (!front || !back) return foreground;
  return `#${[0, 2, 4].map((offset) => Math.round(
    parseInt(back.slice(offset, offset + 2), 16) * (1 - amount)
      + parseInt(front.slice(offset, offset + 2), 16) * amount,
  ).toString(16).padStart(2, '0')).join('')}`;
}

/** Shared source chooser for import-first entry points across the Play app. */
export function AddSoundSources({ theme, onSelect, disabled = false, variant = 'editor' }: {
  theme: Theme;
  onSelect: (action: AddSoundAction) => void;
  disabled?: boolean;
  variant?: 'editor' | 'flow';
}) {
  const { width } = useWindowDimensions();
  const compactPhone = width <= 415;
  const softGradientAngle = theme.name === 'Mint' ? 150 : theme.name === 'Snow' ? 165 : ['Chocolate', 'Grape', 'Nut', 'Blackberry'].includes(theme.name) ? 155 : 160;
  const deviceAudioSupported = isDeviceAudioCaptureSupported();
  if (variant === 'flow') return <View style={styles.flowRoot}>
    <Text style={[styles.flowTitle, { color: theme.text }]}>Add a sound</Text>
    <Text style={[styles.flowIntro, { color: theme.muted }]}>Choose a local file, or record your own audio. Saved clips are limited to 1 minute.</Text>
    <FlowSourceRow theme={theme} icon="file" title="Choose audio or video file" detail="Import from your device · Trim to 60 seconds" featured onPress={() => onSelect('file')} disabled={disabled} />
    <Text style={[styles.flowLabel, { color: theme.muted }]}>OTHER OPTIONS</Text>
    <FlowSourceRow theme={theme} icon="mic" title="Record with microphone" detail="Up to 60 seconds · One-time rights reminder" onPress={() => onSelect('record')} disabled={disabled} />
    {deviceAudioSupported ? <FlowSourceRow theme={theme} icon="device-audio" title="Record device audio" detail="Compatible apps only · Android permission required" onPress={() => onSelect('device-audio')} disabled={disabled} /> : null}
  </View>;
  return <View style={styles.root}>
    <View style={[styles.hero, { borderColor: mixHex(theme.accent, theme.border, 0.57), backgroundColor: theme.surface }]}>
      <GradientFill colors={theme.softGradient} angle={softGradientAngle} />
      <View style={styles.kicker}>
        <View style={styles.kickerDot} />
        <Text style={[styles.kickerText, { color: theme.focus }]}>START WITH A LOCAL FILE</Text>
      </View>
      <View style={[styles.heroIcon, compactPhone && styles.heroIconCompact, { backgroundColor: theme.primaryGradient[0], experimental_backgroundImage: `linear-gradient(145deg, ${theme.primaryGradient[0]} 0%, ${theme.primaryGradient[1]} 100%)` }]}>
        <Icon name="file" size={compactPhone ? 43 : 48} color="#FFFFFF" />
      </View>
      <Text style={[styles.heroTitle, { color: theme.text }]}>Import a sound</Text>
      <View style={styles.steps}>
        <Step label="Choose file" theme={theme} />
        <Text style={[styles.stepArrow, { color: theme.accent }]}>→</Text>
        <Step label="Trim" theme={theme} />
        <Text style={[styles.stepArrow, { color: theme.accent }]}>→</Text>
        <Step label="Save to library" theme={theme} />
      </View>
      <ActionButton label="Choose audio or video file" icon={<Icon name="file" size={19} color="#FFFFFF" />} onPress={() => onSelect('file')} theme={theme} variant="primary" disabled={disabled} buttonStyle={styles.primary} textStyle={styles.primaryLabel} />
      <Text style={[styles.caption, { color: theme.muted }]}>Selected from your device · Save clips up to 1 minute</Text>
    </View>

    <Text style={[styles.sectionLabel, { color: theme.muted }]}>OR RECORD A SOUND</Text>
    <SourceRow theme={theme} icon="mic" title="Use microphone" detail="Record your own audio · Up to 1 minute" onPress={() => onSelect('record')} disabled={disabled} />
    {deviceAudioSupported ? <SourceRow theme={theme} icon="device-audio" title="Record device audio" detail="Compatible apps only · Android permission required" onPress={() => onSelect('device-audio')} disabled={disabled} /> : null}
  </View>;
}

function Step({ label, theme }: { label: string; theme: Theme }) {
  return <View style={[styles.stepBadge, { borderColor: theme.border, backgroundColor: mixHex(theme.accent, theme.surface, 0.09) }]}>
    <Text style={[styles.step, { color: theme.text }]}>{label}</Text>
  </View>;
}

function SourceRow({ theme, icon, title, detail, onPress, disabled }: {
  theme: Theme;
  icon: 'mic' | 'device-audio';
  title: string;
  detail: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} style={({ pressed }) => [styles.option, { backgroundColor: theme.surface, borderColor: theme.border, opacity: disabled ? 0.45 : pressed ? 0.78 : 1 }]}>
    <View style={[styles.optionIcon, { backgroundColor: theme.surfaceAlt }]}><Icon name={icon} size={23} color={theme.accent} /></View>
    <View style={styles.optionCopy}>
      <Text style={[styles.optionTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.optionDetail, { color: theme.muted }]}>{detail}</Text>
    </View>
    <Text style={{ color: theme.muted, fontSize: 21, paddingHorizontal: 2 }}>›</Text>
  </Pressable>;
}

function FlowSourceRow({ theme, icon, title, detail, featured = false, onPress, disabled }: {
  theme: Theme; icon: 'file' | 'mic' | 'device-audio'; title: string; detail: string;
  featured?: boolean; onPress: () => void; disabled: boolean;
}) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`}
    style={({ pressed }) => [styles.flowOption, { backgroundColor: featured ? mixHex(theme.accent, theme.surface, 0.09) : theme.surface, borderColor: featured ? mixHex(theme.accent, theme.border, 0.57) : theme.border, opacity: disabled ? 0.45 : pressed ? 0.78 : 1 }]}>
    <View style={[styles.flowIcon, { backgroundColor: theme.surfaceAlt }]}><Icon name={icon} size={22} color={theme.accent} /></View>
    <View style={styles.flowCopy}><Text style={[styles.flowOptionTitle, { color: theme.text }]}>{title}{featured ? <Text style={[styles.firstChoice, { color: theme.accent }]}>  FIRST CHOICE</Text> : null}</Text><Text numberOfLines={2} style={[styles.flowOptionDetail, { color: theme.muted }]}>{detail}</Text></View>
    <Icon name="arrow-right" size={16} color={theme.muted} />
  </Pressable>;
}

const styles = StyleSheet.create({
  root: { gap: 0 },
  flowRoot: { gap: 0, paddingBottom: 16 },
  flowTitle: { fontSize: 18, lineHeight: 24, fontWeight: '800', marginBottom: 4 },
  flowIntro: { fontSize: 12, lineHeight: 18, marginBottom: 8 },
  flowLabel: { fontSize: 10, lineHeight: 14, letterSpacing: 1.05, fontWeight: '900', marginTop: 5, marginBottom: 8 },
  flowOption: { minHeight: 72, borderWidth: 1, borderRadius: 16, paddingHorizontal: 13, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  flowIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  flowCopy: { flex: 1, minWidth: 0, gap: 3 },
  flowOptionTitle: { fontSize: 13, lineHeight: 18, fontWeight: '800' },
  firstChoice: { fontSize: 9, fontWeight: '900', letterSpacing: 0.4 },
  flowOptionDetail: { fontSize: 11, lineHeight: 16 },
  hero: { position: 'relative', borderWidth: 1.5, borderRadius: 21, paddingHorizontal: 13, paddingTop: 18, paddingBottom: 13, marginBottom: 21, alignItems: 'center', overflow: 'hidden' },
  kicker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginBottom: 9 },
  kickerDot: { width: 8, height: 8, borderRadius: 5, backgroundColor: '#EE5689' },
  kickerText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.45 },
  heroIcon: { width: 80, height: 80, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginTop: 5, marginBottom: 15, elevation: 4 },
  heroIconCompact: { width: 71, height: 71 },
  heroTitle: { fontSize: 20, lineHeight: 25, fontWeight: '900', letterSpacing: -0.35, textAlign: 'center', marginBottom: 10 },
  steps: { flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'center', gap: 7, marginBottom: 20 },
  stepBadge: { maxWidth: 116, borderWidth: 1, borderRadius: 9, paddingHorizontal: 6, paddingVertical: 7, flexShrink: 1, alignItems: 'center', justifyContent: 'center' },
  step: { flexShrink: 1, fontSize: 10, lineHeight: 12, fontWeight: '700', textAlign: 'center' },
  stepArrow: { fontSize: 12, lineHeight: 16, fontWeight: '700' },
  primary: { alignSelf: 'stretch', minHeight: 59, borderRadius: 15 },
  caption: { textAlign: 'center', fontSize: 10, lineHeight: 14, marginTop: 12, paddingHorizontal: 4 },
  sectionLabel: { fontSize: 10, lineHeight: 14, letterSpacing: 1.05, fontWeight: '900', marginBottom: 12 },
  option: { minHeight: 71, marginBottom: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionIcon: { width: 46, height: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  optionCopy: { flex: 1, minWidth: 0, gap: 3 },
  optionTitle: { fontSize: 14, lineHeight: 19, fontWeight: '800' },
  optionDetail: { fontSize: 11, lineHeight: 16 },
  primaryLabel: { fontSize: 16, fontWeight: '800' },
});
