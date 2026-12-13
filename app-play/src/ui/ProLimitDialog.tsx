import { AccessibilityInfo, Modal, Pressable, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { useEffect, useRef } from 'react';
import { ActionButton, Panel } from './controls';
import { Icon } from './Icons';
import type { Theme } from './theme';
import type { BillingSnapshot } from '../monetization/playBilling';
import { textColorForBackground } from './contrast';

export type ProLimitKind = 'padsPerBoard' | 'boards' | 'librarySounds' | 'advancedPlayback';
const copy: Record<ProLimitKind, { title: string; description: (usage: number, limit: number) => string; secondary: string; glyph: string }> = {
  padsPerBoard: { title: 'This board is full', description: (n, max) => `${n} / ${max} pads on this board`, secondary: 'Manage this board', glyph: '▦' },
  boards: { title: 'Room for another board?', description: (n, max) => `${n} of ${max} free boards`, secondary: 'Use my existing boards', glyph: '▤' },
  librarySounds: { title: 'Your library is full', description: (n, max) => `${n} of ${max} free sounds`, secondary: 'Manage my library', glyph: '♫' },
  advancedPlayback: { title: 'Fine-tune every sound', description: () => 'Advanced playback is a Pro feature', secondary: 'Keep standard playback', glyph: '♫' },
};

export function ProLimitDialog({ visible, kind, boardName, count = 0, limit = 0, theme, billing, canSaveLibraryOnly = false, onClose, onUpgrade, onManage, onLibraryOnly }: {
  visible: boolean; kind: ProLimitKind | null; boardName?: string; count?: number; limit?: number; theme: Theme; billing: BillingSnapshot;
  canSaveLibraryOnly?: boolean; onClose: () => void; onUpgrade: () => void; onManage: () => void; onLibraryOnly?: () => void;
}) {
  const heading = useRef<Text>(null);
  useEffect(() => {
    if (!visible || !kind) return;
    const timer = setTimeout(() => { const tag = findNodeHandle(heading.current); if (tag) AccessibilityInfo.setAccessibilityFocus(tag); }, 100);
    return () => clearTimeout(timer);
  }, [visible, kind]);
  if (!kind) return null;
  const item = copy[kind];
  const price = billing.availability === 'available' ? billing.localizedPrice : null;
  const canPurchase = Boolean(price) && !billing.busy;
  const mutedOnSurface = textColorForBackground(theme.muted, theme.text, [theme.surface]);
  const accentOnSurface = textColorForBackground(theme.accent, theme.text, [theme.surface]);
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} accessibilityViewIsModal>
    <View style={styles.scrim}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close Pro message" onPress={onClose} style={StyleSheet.absoluteFill} />
      <Panel theme={theme} style={styles.panel}>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}><Icon name="close" size={19} color={mutedOnSurface} /></Pressable>
        <View style={[styles.icon, { backgroundColor: theme.surfaceAlt }]}><Text style={{ color: textColorForBackground(theme.accent, theme.text, [theme.surfaceAlt]), fontSize: 37, lineHeight: 42, fontWeight: '800' }}>{item.glyph}</Text></View>
        <Text style={[styles.kicker, { color: accentOnSurface }]}>STIMMYZ FREE</Text>
        <Text ref={heading} accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{kind === 'padsPerBoard' && boardName ? `${boardName} is full` : item.title}</Text>
        <Text style={[styles.counter, { backgroundColor: theme.surfaceAlt, color: theme.text }]}>{item.description(count, limit)}</Text>
        <Text style={[styles.body, { color: mutedOnSurface }]}>{kind === 'advancedPlayback' ? 'Your clip still plays normally. These optional controls are included with Stimmyz Pro.' : kind === 'padsPerBoard' ? 'Your existing pads still play. Remove or replace a pad, or add this sound to another board with space.' : 'Your existing content stays available. Make room by managing what you have, or unlock more space.'}</Text>
        <ActionButton label={canPurchase ? `Unlock Pro · ${price}` : 'Explore Stimmyz Pro'} onPress={onUpgrade} theme={theme} variant="primary" gradientStops={['#8c51ed', '#a65ee3', '#d779ae']} buttonStyle={styles.action} textStyle={styles.upgradeLabel} />
        <ActionButton label={item.secondary} onPress={onManage} theme={theme} variant="secondary" buttonStyle={styles.action} />
        {kind === 'padsPerBoard' && canSaveLibraryOnly && onLibraryOnly ? <ActionButton label="Save in Library only" onPress={onLibraryOnly} theme={theme} variant="secondary" buttonStyle={styles.action} /> : null}
        <Text style={[styles.footer, { color: mutedOnSurface }]}>One payment, lifetime access · No subscriptions</Text>
        </ScrollView>
      </Panel>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  scrim: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 18, backgroundColor: 'rgba(0,0,0,0.55)' },
  panel: { width: '100%', maxWidth: 420, maxHeight: '90%', paddingHorizontal: 19, paddingTop: 24, paddingBottom: 12 },
  scroll: { flexGrow: 0 }, content: { alignItems: 'center', gap: 9, paddingBottom: 4 },
  close: { position: 'absolute', top: 7, right: 8, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 72, height: 72, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
  kicker: { fontSize: 10, letterSpacing: 1.2, fontWeight: '900' }, title: { fontSize: 22, lineHeight: 27, fontWeight: '900', textAlign: 'center' },
  counter: { borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6, fontSize: 11, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 13, lineHeight: 19, textAlign: 'center', paddingHorizontal: 4, marginVertical: 3 }, action: { width: '100%', minHeight: 48, borderRadius: 13 }, upgradeLabel: { fontSize: 13, fontWeight: '900' }, footer: { fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 1 },
});
