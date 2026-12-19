import { Pressable, StyleSheet, Text, View } from 'react-native';
import { isDeviceAudioCaptureSupported } from '../media/deviceAudioCapture';
import { ActionButton } from './controls';
import { Icon } from './Icons';
import { candyShadows, type Theme } from './theme';

export type AddSoundAction = 'file' | 'record' | 'device-audio';

/** Shared source chooser for import-first entry points across the Play app. */
export function AddSoundSources({ theme, onSelect, disabled = false }: {
  theme: Theme;
  onSelect: (action: AddSoundAction) => void;
  disabled?: boolean;
  variant?: 'editor' | 'flow';
}) {
  const deviceAudioSupported = isDeviceAudioCaptureSupported();
  return <View style={styles.root}>
    <Text style={[styles.heroTitle, { color: theme.text }]}>Import a sound</Text>
    <Text style={[styles.editorIntro, { color: theme.muted }]}>Choose a local file, trim a moment, then save it.</Text>
    <ActionButton label="Choose audio or video file" onPress={() => onSelect('file')} theme={theme} variant="primary" disabled={disabled} buttonStyle={styles.primary} textStyle={styles.primaryLabel} />
    <Text style={[styles.caption, { color: theme.muted }]}>Save clips up to 1 minute</Text>

    <Text style={[styles.sectionLabel, { color: theme.text }]}>Or record a sound</Text>
    <SourceRow theme={theme} icon="mic" title="Use microphone" detail="Record your own audio" onPress={() => onSelect('record')} disabled={disabled} />
    {deviceAudioSupported ? <SourceRow theme={theme} icon="device-audio" title="Record device audio" detail="Compatible apps only. Permission required." onPress={() => onSelect('device-audio')} disabled={disabled} /> : null}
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
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${title}. ${detail}`} style={({ pressed }) => [styles.option, { boxShadow: pressed ? candyShadows(theme).pressed : candyShadows(theme).panel, backgroundColor: theme.surface, borderColor: theme.border, opacity: disabled ? 0.45 : pressed ? 0.78 : 1 }]}>
    <Icon name={icon} size={16} color={theme.accentText} />
    <View style={styles.optionCopy}>
      <Text style={[styles.optionTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.optionDetail, { color: theme.muted }]}>{detail}</Text>
    </View>
    <Icon name="arrow-right" size={16} color={theme.accentText} />
  </Pressable>;
}

const styles = StyleSheet.create({
  root: { gap: 0 },
  heroTitle: { fontSize: 24, letterSpacing: 0.7, top: 1, lineHeight: 32, fontWeight: '700', marginBottom: 14 },
  editorIntro: { fontSize: 14, lineHeight: 22, marginBottom: 20 },
  primary: { alignSelf: 'stretch', minHeight: 44, borderRadius: 22 },
  caption: { textAlign: 'left', fontSize: 12, lineHeight: 16, marginTop: 16, marginBottom: 25 },
  sectionLabel: { fontSize: 15, letterSpacing: 0.25, top: 1, lineHeight: 20, fontWeight: '700', marginBottom: 14 },
  option: { minHeight: 66, marginBottom: 9, borderWidth: 1, borderRadius: 22, paddingHorizontal: 12, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  optionCopy: { flex: 1, minWidth: 0, gap: 4 },
  optionTitle: { fontSize: 14, lineHeight: 19, fontFamily: 'sans-serif-black', letterSpacing: 0.25, top: 1 },
  optionDetail: { fontSize: 11, lineHeight: 17 },
  primaryLabel: { fontSize: 16, letterSpacing: 0.3 },
});
