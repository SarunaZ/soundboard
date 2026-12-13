import { AccessibilityInfo, Image, Pressable, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { useEffect, useRef } from 'react';
const icon = require('../../assets/stimyz/icon.png') as number;
import { ActionButton } from './controls';
import { Icon } from './Icons';
import type { Theme } from './theme';
import type { BillingSnapshot } from '../monetization/playBilling';
import type { EntitlementState } from '../monetization/entitlements';
import { contrastRatio } from './contrast';

const benefits = [
  ['board', 'Unlimited pad placements', 'Keep every perfect reaction ready.'],
  ['file', 'Unlimited boards & library', 'Make space for every mood and moment.'],
  ['music', 'Per-sound volume & boost', 'Balance clips independently.'],
  ['repeat', 'Repeat & loop playback', 'Set clips to play more than once.'],
] as const;

function mixHex(foreground: string, background: string, foregroundWeight: number): string {
  const front = foreground.match(/^#([\da-f]{6})$/i)?.[1];
  const back = background.match(/^#([\da-f]{6})$/i)?.[1];
  if (!front || !back) return background;
  return `#${[0, 2, 4].map((offset) => Math.round(
    parseInt(back.slice(offset, offset + 2), 16) * (1 - foregroundWeight)
      + parseInt(front.slice(offset, offset + 2), 16) * foregroundWeight,
  ).toString(16).padStart(2, '0')).join('')}`;
}

function colorToward(from: string, to: string, amount: number): string {
  return mixHex(to, from, amount);
}

function readableThemeColor(preferred: string, foreground: string, backgrounds: readonly string[], minimumContrast = 4.5): string {
  if (backgrounds.every((background) => contrastRatio(preferred, background) >= minimumContrast)) return preferred;
  if (!backgrounds.every((background) => contrastRatio(foreground, background) >= minimumContrast)) return foreground;
  let low = 0;
  let high = 1;
  for (let step = 0; step < 24; step += 1) {
    const middle = (low + high) / 2;
    const candidate = colorToward(preferred, foreground, middle);
    if (backgrounds.every((background) => contrastRatio(candidate, background) >= minimumContrast)) high = middle;
    else low = middle;
  }
  return colorToward(preferred, foreground, high);
}

function heroBackgrounds(surface: string, start: string, end: string): string[] {
  return Array.from({ length: 21 }, (_, index) => {
    const amount = index / 20;
    return amount <= 0.56
      ? mixHex(surface, start, amount / 0.56)
      : mixHex(end, surface, (amount - 0.56) / 0.44);
  });
}

function gradientColor(position: number): string {
  const stops = ['#f37aa5', '#9b66e7', '#5c9be6'];
  const scaled = Math.max(0, Math.min(1, position)) * (stops.length - 1);
  const segment = Math.min(stops.length - 2, Math.floor(scaled));
  const fraction = scaled - segment;
  const start = stops[segment]!.slice(1);
  const end = stops[segment + 1]!.slice(1);
  return `#${[0, 2, 4].map((offset) => Math.round(
    parseInt(start.slice(offset, offset + 2), 16) * (1 - fraction)
      + parseInt(end.slice(offset, offset + 2), 16) * fraction,
  ).toString(16).padStart(2, '0')).join('')}`;
}

function GradientPhrase({ phrase }: { phrase: string }) {
  const characters = Array.from(phrase);
  return <>{characters.map((character, index) => <Text key={`${index}-${character}`} style={{ color: gradientColor(index / Math.max(1, characters.length - 1)) }}>{character}</Text>)}</>;
}

export function ProScreen({ theme, billing, entitlement, onBack, onPurchase, onRestore, onRetry }: {
  theme: Theme; billing: BillingSnapshot; entitlement: EntitlementState; onBack: () => void;
  onPurchase: () => void; onRestore: () => void; onRetry: () => void;
}) {
  const pro = entitlement.tier === 'pro';
  const priceAvailable = billing.availability === 'available' && Boolean(billing.localizedPrice);
  const purchaseAvailable = priceAvailable && !billing.busy && !pro;
  const priceCopy = priceAvailable ? billing.localizedPrice! : null;
  const heroStart = mixHex(theme.accent, theme.surface, 0.15);
  const heroEnd = mixHex('#F9B1C8', theme.surface, 0.21);
  const heroSurfaces = heroBackgrounds(theme.surface, heroStart, heroEnd);
  const mutedOnHero = readableThemeColor(theme.muted, theme.text, heroSurfaces);
  const mutedOnSurface = readableThemeColor(theme.muted, theme.text, [theme.surface]);
  const mutedOnBackground = readableThemeColor(theme.muted, theme.text, [theme.background]);
  const accentOnHero = readableThemeColor(theme.accent, theme.text, heroSurfaces);
  const accentOnSurface = readableThemeColor(theme.accent, theme.text, [theme.surface], 3);
  const accentOnBackground = readableThemeColor(theme.accent, theme.text, [theme.background]);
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
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { backgroundColor: theme.surface, borderColor: theme.border, experimental_backgroundImage: `linear-gradient(154deg, ${heroStart} 0%, ${theme.surface} 56%, ${heroEnd} 100%)` }]}>
        <Image source={icon} resizeMode="contain" accessibilityLabel="Stimmyz app icon" style={styles.icon} />
        <Text style={[styles.kicker, { color: accentOnHero }]}>YOUR SOUND UNIVERSE, UNLIMITED</Text>
        <Text ref={heading} accessibilityRole="header" accessibilityLabel={pro ? 'Your sound universe.' : 'Make room for every moment.'} style={[styles.title, { color: theme.text }]}>{pro ? 'Your sound universe.' : <>Make room for{'\n'}<Text><GradientPhrase phrase="every moment." /></Text></>}</Text>
        <Text style={[styles.subtitle, { color: mutedOnHero }]}>{pro ? 'Stimmyz Pro is active. Thanks for supporting the app.' : 'Keep everything you love about Stimmyz. Unlock more space and fine-tune every clip.'}</Text>
      </View>
      <View style={[styles.priceCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={{ flex: 1 }}><Text style={[styles.smallBold, { color: theme.text }]}>ONE-TIME UNLOCK</Text><Text style={[styles.priceHint, { color: mutedOnSurface }]}>One payment. Yours for life.</Text></View>
        <Text accessibilityLabel={priceCopy ? `Localized price ${priceCopy}` : 'Price unavailable'} style={[styles.price, { color: accentOnSurface }]}>{priceCopy ?? '—'}</Text>
      </View>
      <Text style={[styles.section, { color: mutedOnBackground }]}>EVERYTHING INCLUDED</Text>
      <View style={styles.benefits}>{benefits.map(([glyph, title, detail]) => <View key={title} style={[styles.benefit, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={[styles.benefitIcon, { backgroundColor: theme.surfaceAlt }]}>{glyph === 'repeat' ? <Text style={{ fontSize: 18, color: theme.accent }}>↻</Text> : <Icon name={glyph} size={19} color={theme.accent} />}</View>
        <View style={{ flex: 1, minWidth: 0 }}><Text style={[styles.benefitTitle, { color: theme.text }]}>{title}</Text><Text style={[styles.benefitDetail, { color: mutedOnSurface }]}>{detail}</Text></View>
        <Text style={{ color: theme.accent, fontSize: 17, fontWeight: '900' }}>✓</Text>
      </View>)}</View>
      <Text style={[styles.freeCopy, { color: mutedOnBackground }]}>✦ All recording methods, trimming, artwork, themes and ZIP backup remain free.</Text>
      <Text style={[styles.offlineCopy, { color: mutedOnBackground }]}>Pro works offline for up to 7 days after a successful Google Play check. Reconnect to refresh ownership.</Text>
    </ScrollView>
    <View style={[styles.checkout, { backgroundColor: theme.background }]}>
      {billing.message ? <Text accessibilityLiveRegion="polite" style={[styles.status, { color: mutedOnBackground }]}>{billing.message}</Text> : null}
      {!pro ? <>
        <ActionButton label={billing.busy ? 'Connecting to Google Play…' : purchaseAvailable ? `Unlock Stimmyz Pro · ${priceCopy}` : 'Purchase unavailable'} onPress={onPurchase} theme={theme} variant="primary" gradientStops={['#8c51ed', '#a65ee3', '#d779ae']} disabled={!purchaseAvailable} buttonStyle={styles.primary} textStyle={styles.primaryLabel} />
        {!priceAvailable ? <ActionButton label={billing.availability === 'loading' ? 'Checking Google Play' : 'Retry price lookup'} onPress={onRetry} theme={theme} variant="secondary" disabled={billing.busy} /> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Maybe later" onPress={onBack} style={[styles.maybeLater, { backgroundColor: theme.background, borderColor: theme.border }]}><Text style={[styles.maybeLaterLabel, { color: accentOnBackground }]}>Maybe later</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Restore purchase" disabled={billing.busy} onPress={onRestore} style={styles.restore}><Text style={{ color: accentOnBackground, fontWeight: '800' }}>Restore purchase</Text></Pressable>
      </> : <ActionButton label="Continue" onPress={onBack} theme={theme} variant="primary" gradientStops={['#8c51ed', '#a65ee3', '#d779ae']} buttonStyle={styles.primary} textStyle={styles.primaryLabel} />}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  screen: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 12, paddingHorizontal: 0, flexDirection: 'column' },
  header: { minHeight: 51, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 23, paddingTop: 11, paddingBottom: 7 },
  back: { width: 39, height: 39, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontSize: 12, letterSpacing: 1.8, fontWeight: '900' }, scroll: { flex: 1, minHeight: 0 }, content: { gap: 11, paddingBottom: 12 },
  hero: { borderWidth: 1, borderRadius: 28, minHeight: 0, marginHorizontal: 15, paddingHorizontal: 19, paddingVertical: 13, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 83, height: 83, borderRadius: 24, marginBottom: 8 }, kicker: { fontSize: 9, letterSpacing: 1.3, fontWeight: '900' },
  title: { fontSize: 26, lineHeight: 28, letterSpacing: -1, fontWeight: '900', textAlign: 'center', marginTop: 6, marginBottom: 6 }, subtitle: { fontSize: 11, lineHeight: 17, textAlign: 'center', maxWidth: 325 },
  priceCard: { minHeight: 56, marginHorizontal: 16, marginTop: 12, borderWidth: 1, borderRadius: 17, paddingHorizontal: 15, paddingVertical: 8, flexDirection: 'row', alignItems: 'center' }, smallBold: { fontSize: 11, letterSpacing: 0.5, fontWeight: '900' }, priceHint: { fontSize: 11, marginTop: 4 }, price: { fontSize: 27, fontWeight: '900' },
  section: { marginHorizontal: 24, fontSize: 10, fontWeight: '900', letterSpacing: 1.1, marginTop: 4 }, benefits: { marginHorizontal: 20, gap: 7 }, benefit: { minHeight: 49, borderWidth: 1, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 11 }, benefitIcon: { width: 37, height: 37, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }, benefitTitle: { fontSize: 12, lineHeight: 15, fontWeight: '900' }, benefitDetail: { fontSize: 10, lineHeight: 14 },
  offlineCopy: { marginHorizontal: 22, fontSize: 12, lineHeight: 17, textAlign: 'center' }, freeCopy: { marginHorizontal: 22, fontSize: 10, lineHeight: 14, textAlign: 'center' }, status: { fontSize: 12, textAlign: 'center' }, checkout: { flexShrink: 0, gap: 7, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 12, borderTopWidth: 0, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, elevation: 2 }, primary: { minHeight: 50, borderRadius: 14 }, primaryLabel: { fontSize: 13, fontWeight: '900' }, maybeLater: { minHeight: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }, maybeLaterLabel: { fontSize: 13, fontWeight: '900' }, restore: { minHeight: 36, alignItems: 'center', justifyContent: 'center' },
});
