import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
const logo = require('../../assets/stimyz/stimmyz-logo-transparent.png') as number;
import { openPrivacyPolicy } from '../onboarding/privacyLink';
import { Icon } from './Icons';
import type { Theme } from './theme';

export function OnboardingFlow({ theme, onFinish }: { theme: Theme; onFinish: () => void }) {
  const [linkError, setLinkError] = useState(false);
  return <View style={[styles.screen, { backgroundColor: theme.background }]}>
    <View style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Image source={logo} resizeMode="contain" accessibilityLabel="Stimmyz" style={styles.logo} />
      <View style={[styles.miniBoard, { borderColor: theme.border, backgroundColor: theme.surfaceAlt }]}>
        {['✨', '🔊', '😂', '🎵', '💬', '🎉', '⚡', '🎤'].map((glyph, index) => <View key={index} style={[styles.pad, { backgroundColor: ['#fa4458', '#ff8647', '#ffc948', '#55d96c', '#32d7d0', '#249af5', '#7f4bee', '#ec41ac'][index] }]}><Text style={styles.glyph}>{glyph}</Text></View>)}
      </View>
      <View style={[styles.musicBadge, { backgroundColor: theme.accent }]}><Icon name="music" size={20} color="#FFFFFF" /></View>
    </View>
    <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>Your sounds.{ '\n'}<Text style={{ color: theme.accent }}>Your soundboard.</Text></Text>
    <Text style={[styles.subtitle, { color: theme.muted }]}>Capture a funny moment, trim it down, and play it whenever you like. Build a collection that’s totally yours.</Text>
    <View style={styles.badges}>{[['mic', 'Record'], ['upload', 'Import'], ['play', 'Play']].map(([icon, label]) => <View key={label} style={[styles.badge, { backgroundColor: theme.surface, borderColor: theme.border }]}><Icon name={icon as 'mic' | 'upload' | 'play'} size={17} color={theme.accent} /><Text style={{ color: theme.text, fontSize: 14, fontWeight: '700' }}>{label}</Text></View>)}</View>
    <Text style={[styles.privacyCopy, { color: theme.muted }]}>Your sounds stay on this device unless you export a backup. No account or usage analytics is required.</Text>
    <Pressable accessibilityRole="link" onPress={async () => { setLinkError(!(await openPrivacyPolicy())); }} style={styles.policy}><Text style={{ color: theme.text, fontWeight: '800', textDecorationLine: 'underline' }}>Read our Privacy Policy ↗</Text></Pressable>
    {linkError ? <Text accessibilityLiveRegion="polite" style={{ color: theme.danger }}>Could not open the policy link.</Text> : null}
    <View style={{ flex: 1 }} />
    <Pressable accessibilityRole="button" accessibilityLabel="Open my soundboard" onPress={onFinish} style={[styles.primary, { backgroundColor: theme.accent }]}><Text style={styles.primaryText}>Open my soundboard</Text><Text style={styles.arrow}>→</Text></Pressable>
    <Text style={[styles.footer, { color: theme.muted }]}>No account needed · Your sounds stay on your device</Text>
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 23, paddingBottom: 12, alignItems: 'center' },
  hero: { width: '100%', minHeight: 310, borderWidth: 1, borderRadius: 26, paddingVertical: 24, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', overflow: 'visible', marginTop: 24 },
  logo: { width: 220, height: 75, maxWidth: '92%' }, miniBoard: { width: 258, maxWidth: '90%', padding: 11, borderWidth: 1, borderRadius: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 19 },
  pad: { width: '23%', aspectRatio: 1, borderRadius: 11, alignItems: 'center', justifyContent: 'center' }, glyph: { fontSize: 23 }, musicBadge: { position: 'absolute', top: 43, left: 25, width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  title: { textAlign: 'center', fontWeight: '900', fontSize: 28, lineHeight: 34, letterSpacing: -0.8, marginTop: 22 }, subtitle: { textAlign: 'center', fontSize: 14, lineHeight: 21, marginTop: 9, maxWidth: 350 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 9, marginTop: 20 }, badge: { flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderRadius: 20, paddingHorizontal: 11, paddingVertical: 8 },
  privacyCopy: { textAlign: 'center', fontSize: 12, lineHeight: 18, marginTop: 17 }, policy: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  primary: { minHeight: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingHorizontal: 20, width: '100%' }, primaryText: { fontSize: 16, lineHeight: 23, textAlign: 'center', fontWeight: '900', color: '#fff' }, arrow: { fontSize: 20, fontWeight: '800', color: '#fff', marginLeft: 8 }, footer: { marginTop: 10, fontSize: 11, textAlign: 'center', lineHeight: 16 },
});
