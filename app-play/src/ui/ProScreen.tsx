import { AccessibilityInfo, Image, Pressable, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { useEffect, useRef } from 'react';
const icon = require('../../assets/stimyz/icon.png') as number;
import { ActionButton } from './controls';
import { Icon } from './Icons';
import type { Theme } from './theme';
import type { BillingSnapshot } from '../monetization/playBilling';
import type { EntitlementState } from '../monetization/entitlements';
import { textColorForBackground } from './contrast';

const benefits = [
  ['board', 'Unlimited pad placements', 'Keep every perfect reaction ready.'],
  ['file', 'Unlimited boards & library', 'Make space for every mood and moment.'],
  ['music', 'Per-sound volume & boost', 'Balance clips independently.'],
  ['repeat', 'Repeat & loop playback', 'Set clips to play more than once.'],
] as const;

export function ProScreen({ theme, billing, entitlement, onBack, onPurchase, onRestore, onRetry }: {
  theme: Theme; billing: BillingSnapshot; entitlement: EntitlementState; onBack: () => void;
  onPurchase: () => void; onRestore: () => void; onRetry: () => void;
}) {
  const pro = entitlement.tier === 'pro';
  const priceAvailable = billing.availability === 'available' && Boolean(billing.localizedPrice);
  const purchaseAvailable = priceAvailable && !billing.busy && !pro;
  const priceCopy = priceAvailable ? billing.localizedPrice! : null;
  const mutedOnHero = textColorForBackground(theme.muted, theme.text, theme.softGradient);
  const mutedOnSurface = textColorForBackground(theme.muted, theme.text, [theme.surface]);
  const mutedOnBackground = textColorForBackground(theme.muted, theme.text, [theme.background]);
  const accentOnHero = textColorForBackground(theme.accent, theme.text, theme.softGradient);
  const accentOnSurface = textColorForBackground(theme.accent, theme.text, [theme.surface]);
  const accentOnBackground = textColorForBackground(theme.accent, theme.text, [theme.background]);
  const heading = useRef<Text>(null);
  useEffect(() => {
    const timer = setTimeout(() => { const tag = findNodeHandle(heading.current); if (tag) AccessibilityInfo.setAccessibilityFocus(tag); }, 100);
    return () => clearTimeout(timer);
  }, []);
  return <View style={[styles.screen, { backgroundColor: theme.background }]}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={[styles.back, { backgroundColor: theme.surface, borderColor: theme.border }]}><Icon name="back" size={21} color={theme.text} /></Pressable>
      <Text accessibilityRole="header" style={[styles.eyebrow, { color: mutedOnBackground }]}>STIMMYZ <Text style={{ color: accentOnBackground }}>PRO</Text></Text>
      <Text style={{ fontSize: 22, color: accentOnBackground }}>✦</Text>
    </View>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.border, experimental_backgroundImage: `linear-gradient(145deg, ${theme.softGradient[0]} 0%, ${theme.softGradient[1]} 100%)` }]}>
        <Image source={icon} resizeMode="contain" accessibilityLabel="Stimmyz app icon" style={styles.icon} />
        <Text style={[styles.kicker, { color: accentOnHero }]}>YOUR SOUND UNIVERSE, UNLIMITED</Text>
        <Text ref={heading} accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{pro ? 'Your sound universe.' : <>Make room for{'\n'}<Text style={{ color: accentOnHero }}>every moment.</Text></>}</Text>
        <Text style={[styles.subtitle, { color: mutedOnHero }]}>{pro ? 'Stimmyz Pro is active. Thanks for supporting the app.' : 'Keep everything you love about Stimmyz. Unlock more space and fine-tune every clip.'}</Text>
      </View>
      <View style={[styles.priceCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={{ flex: 1 }}><Text style={[styles.smallBold, { color: theme.text }]}>ONE-TIME UNLOCK</Text><Text style={[styles.priceHint, { color: mutedOnSurface }]}>One payment. Yours for life.</Text></View>
        <Text accessibilityLabel={priceCopy ? `Localized price ${priceCopy}` : 'Price unavailable'} style={[styles.price, { color: accentOnSurface }]}>{priceCopy ?? '—'}</Text>
      </View>
      <Text style={[styles.offlineCopy, { color: mutedOnBackground }]}>Pro works offline for up to 7 days after a successful Google Play check. Reconnect to refresh ownership.</Text>
      <Text style={[styles.section, { color: mutedOnBackground }]}>EVERYTHING INCLUDED</Text>
      <View style={styles.benefits}>{benefits.map(([glyph, title, detail]) => <View key={title} style={[styles.benefit, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={[styles.benefitIcon, { backgroundColor: theme.surfaceAlt }]}>{glyph === 'repeat' ? <Text style={{ fontSize: 18, color: theme.accent }}>↻</Text> : <Icon name={glyph} size={19} color={theme.accent} />}</View>
        <View style={{ flex: 1, minWidth: 0 }}><Text style={[styles.benefitTitle, { color: theme.text }]}>{title}</Text><Text style={[styles.benefitDetail, { color: mutedOnSurface }]}>{detail}</Text></View>
        <Text style={{ color: theme.accent, fontSize: 17, fontWeight: '900' }}>✓</Text>
      </View>)}</View>
      <Text style={[styles.freeCopy, { color: mutedOnBackground }]}>✦ All recording methods, trimming, artwork, themes and ZIP backup remain free.</Text>
      {billing.message ? <Text accessibilityLiveRegion="polite" style={[styles.status, { color: mutedOnBackground }]}>{billing.message}</Text> : null}
      {!pro ? <>
        <ActionButton label={billing.busy ? 'Connecting to Google Play…' : purchaseAvailable ? `Unlock Stimmyz Pro · ${priceCopy}` : 'Purchase unavailable'} onPress={onPurchase} theme={theme} variant="primary" disabled={!purchaseAvailable} buttonStyle={styles.primary} />
        {!priceAvailable ? <ActionButton label={billing.availability === 'loading' ? 'Checking Google Play' : 'Retry price lookup'} onPress={onRetry} theme={theme} variant="secondary" disabled={billing.busy} /> : null}
        <ActionButton label="Maybe later" onPress={onBack} theme={theme} variant="secondary" />
        <Pressable accessibilityRole="button" accessibilityLabel="Restore purchase" disabled={billing.busy} onPress={onRestore} style={styles.restore}><Text style={{ color: accentOnBackground, fontWeight: '800' }}>Restore purchase</Text></Pressable>
      </> : <ActionButton label="Continue" onPress={onBack} theme={theme} variant="primary" buttonStyle={styles.primary} />}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  screen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 12, paddingHorizontal: 23 },
  header: { minHeight: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 42, height: 42, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 12, letterSpacing: 1.8, fontWeight: '900' }, content: { gap: 11, paddingBottom: 14 },
  hero: { borderWidth: 1, borderRadius: 24, minHeight: 222, paddingHorizontal: 18, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 74, height: 74, borderRadius: 18, marginBottom: 9 }, kicker: { fontSize: 9, letterSpacing: 1.1, fontWeight: '900' },
  title: { fontSize: 25, lineHeight: 29, letterSpacing: -0.7, fontWeight: '900', textAlign: 'center', marginTop: 4 }, subtitle: { fontSize: 12, lineHeight: 17, textAlign: 'center', maxWidth: 300, marginTop: 5 },
  priceCard: { minHeight: 56, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center' }, smallBold: { fontSize: 10, letterSpacing: 0.5, fontWeight: '900' }, priceHint: { fontSize: 11, marginTop: 3 }, price: { fontSize: 24, fontWeight: '900' },
  section: { fontSize: 10, fontWeight: '900', letterSpacing: 1.1, marginTop: 2 }, benefits: { gap: 6 }, benefit: { minHeight: 49, borderWidth: 1, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', gap: 9 }, benefitIcon: { width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, benefitTitle: { fontSize: 11, lineHeight: 15, fontWeight: '900' }, benefitDetail: { fontSize: 10, lineHeight: 14 },
  offlineCopy: { fontSize: 12, lineHeight: 17, textAlign: 'center', paddingHorizontal: 8 }, freeCopy: { fontSize: 10, lineHeight: 14, textAlign: 'center', paddingHorizontal: 8 }, status: { fontSize: 12, textAlign: 'center' }, primary: { minHeight: 49, borderRadius: 13 }, restore: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
