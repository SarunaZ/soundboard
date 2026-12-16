import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Theme } from './theme';
import { ActionButton, Panel } from './controls';
import { Icon } from './Icons';
import { contrastForeground } from './contrast';

// Deliberately inactive until the owner confirms the published policy. No probe or request is made on modal open.
const TERMS_PAGE_PUBLISHED = false;
const TERMS_URL = TERMS_PAGE_PUBLISHED ? 'https://stimmyz.app/terms/' : null;

export function RecordingRightsModal({
  visible, theme, error, onDismiss, onAccept,
}: {
  visible: boolean;
  theme: Theme;
  error?: string;
  onDismiss: () => void;
  onAccept: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const stackedActions = width < 380 || fontScale > 1.2;
  useEffect(() => {
    if (visible) { setChecked(false); setShowSummary(false); }
  }, [visible]);
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onDismiss} statusBarTranslucent accessibilityViewIsModal>
    <View style={[styles.scrim, { paddingTop: Math.max(20, insets.top + 12), paddingBottom: Math.max(20, insets.bottom + 12) }]}>
      <Panel theme={theme} style={styles.card}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={[styles.mark, { backgroundColor: theme.surfaceAlt }]}><Icon name="file" size={27} color={theme.accent} /></View>
        <Text style={[styles.kicker, { color: theme.accent }]}>BEFORE YOU RECORD</Text>
        <Text accessibilityRole="header" style={[styles.modalTitle, { color: theme.text }]}>Record responsibly</Text>
        <Text style={[styles.intro, { color: theme.text }]}>Only record audio you created, have permission to use, or are otherwise legally allowed to record. Respect copyright and others’ rights.</Text>
        <Pressable onPress={() => setShowSummary((current) => !current)} accessibilityRole="button" accessibilityState={{ expanded: showSummary }} style={styles.readLink}>
          <Text style={{ color: theme.focus, fontWeight: '800', fontSize: 13, textDecorationLine: 'underline' }}>{showSummary ? 'Hide' : 'Read'} recording guidance</Text>
          <Text style={{ color: theme.focus, fontSize: 14, fontWeight: '800' }}>→</Text>
        </Pressable>
        {showSummary ? <View style={[styles.summary, { backgroundColor: theme.raised, borderColor: theme.border }]}>
          <Text style={{ color: theme.text, fontWeight: '800', fontSize: 13 }}>Recording guidance</Text>
          <Text style={{ color: theme.text, fontSize: 13, lineHeight: 19 }}>Use recording only for audio you created, have permission to use, or are otherwise legally allowed to record. Keep other people’s rights and applicable restrictions in mind. A license or legal exception may allow recording.</Text>
          {TERMS_URL ? <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(TERMS_URL).catch(() => {}); }} style={styles.publishedLink}><Text style={{ color: theme.focus, fontSize: 13, fontWeight: '800' }}>Open published Terms of Service</Text></Pressable> : null}
        </View> : null}
        <Pressable onPress={() => setChecked((current) => !current)} accessibilityRole="checkbox" accessibilityLabel="I understand that I am responsible for having the right to record and use this audio" accessibilityState={{ checked }} style={[styles.checkboxRow, { backgroundColor: theme.surfaceAlt, borderColor: theme.border }]}>
          <View style={[styles.checkbox, { borderColor: checked ? theme.primary : theme.muted, backgroundColor: checked ? theme.primary : theme.surface }]}>{checked ? <Text style={[styles.checkmark, { color: contrastForeground(theme.primary) }]}>✓</Text> : null}</View>
          <Text style={{ flex: 1, color: theme.text, fontSize: 14, lineHeight: 20 }}>I understand that I’m responsible for having the right to record and use this audio.</Text>
        </Pressable>
        </ScrollView>
        {error ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}
        <View style={[styles.actions, stackedActions && styles.actionsStacked]}>
          <ActionButton label="Not now" onPress={onDismiss} theme={theme} variant="secondary" buttonStyle={stackedActions ? styles.stackedActionButton : styles.inlineActionButton} />
          <ActionButton label="Continue" onPress={() => { if (checked) onAccept(); }} theme={theme} variant="primary" buttonStyle={stackedActions ? styles.stackedActionButton : styles.inlineActionButton} disabled={!checked} />
        </View>
        <Text style={[styles.rightsFooter, { color: theme.muted }]}>{TERMS_URL ? 'This reminder does not replace the Terms of Service.' : 'This reminder is not acceptance of the Terms of Service.'} Importing files, playing sounds, and browsing remain available without it.</Text>
      </Panel>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', paddingHorizontal: 25, backgroundColor: 'rgba(0, 0, 0, 0.46)' },
  card: { gap: 0, padding: 22, borderRadius: 19, borderWidth: 0, maxHeight: '86%' },
  scroll: { flexShrink: 1 }, scrollContent: { gap: 0 },
  mark: { width: 54, height: 54, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  kicker: { fontSize: 10, lineHeight: 15, letterSpacing: 1.1, fontWeight: '900', marginBottom: 8 },
  modalTitle: { fontSize: 20, lineHeight: 27, fontWeight: '800', marginBottom: 4 },
  intro: { fontSize: 14, lineHeight: 22, marginBottom: 15 },
  readLink: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 7, marginBottom: 4 },
  summary: { gap: 8, padding: 12, borderWidth: 1, borderRadius: 14 },
  publishedLink: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  checkboxRow: { minHeight: 64, flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderRadius: 13, padding: 12, marginBottom: 3 },
  checkbox: { width: 18, height: 18, borderWidth: 1, borderRadius: 4, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  checkmark: { color: '#fff', fontWeight: '900', fontSize: 16, lineHeight: 19 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 }, actionsStacked: { flexDirection: 'column' },
  rightsFooter: { fontSize: 11, lineHeight: 15, marginTop: 12 },
  inlineActionButton: { flex: 1, minWidth: 0 }, stackedActionButton: { width: '100%', minWidth: 0 },
});
