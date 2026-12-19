import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text, View, findNodeHandle } from 'react-native';
import { useEffect, useRef } from 'react';
import { ActionButton } from './controls';
import { Icon } from './Icons';
import { candyShadows, type Theme } from './theme';
import type { BillingSnapshot } from '../monetization/playBilling';
import type { EntitlementState } from '../monetization/entitlements';

const benefits = ['Unlimited pad placements', 'Unlimited boards & library', 'Per-sound volume & boost', 'Repeat & loop playback'];

export function ProScreen({ theme, billing, entitlement, onBack, onPurchase, onRestore, onRetry }: {
  theme: Theme; billing: BillingSnapshot; entitlement: EntitlementState; onBack: () => void;
  onPurchase: () => void; onRestore: () => void; onRetry: () => void;
}) {
  const pro = entitlement.tier === 'pro';
  const priceAvailable = billing.availability === 'available' && Boolean(billing.localizedPrice);
  const purchaseAvailable = priceAvailable && !billing.busy && !pro;
  const heading = useRef<Text>(null);
  useEffect(() => {
    const timer = setTimeout(() => { const tag = findNodeHandle(heading.current); if (tag) AccessibilityInfo.setAccessibilityFocus(tag); }, 100);
    return () => clearTimeout(timer);
  }, []);
  return <ScrollView style={[styles.screen, { backgroundColor: theme.background }]} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack}
        style={({ pressed }) => [styles.back, { backgroundColor: theme.surface, borderColor: theme.border, boxShadow: pressed ? candyShadows(theme).pressed : candyShadows(theme).circle }]}>
        <Icon name="back" size={22} color={theme.text} />
      </Pressable>
      <Text ref={heading} accessibilityRole="header" style={[styles.pageTitle, { color: theme.text }]}>Stimmyz Pro</Text>
    </View>
    <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>{pro ? 'Your sound universe.' : 'Make room for every moment.'}</Text>
    <Text style={[styles.copy, { color: theme.text }]}>{pro ? 'Stimmyz Pro is active. Thanks for supporting the app.' : 'More space and control for your sounds.'}</Text>
    <View style={styles.benefits}>{benefits.map((benefit) => <View key={benefit} style={[styles.benefit, { borderBottomColor: theme.border }]}>
      <Text style={[styles.benefitTitle, { color: theme.text }]}>{benefit}</Text>
    </View>)}</View>
    <Text style={[styles.copy, { color: theme.text }]}>Recording, trimming, artwork, themes and ZIP backup remain free.</Text>
    <Text style={[styles.copy, { color: theme.text }]}>Pro works offline for up to 7 days after a successful Google Play check. Reconnect to refresh ownership.</Text>
    <View style={[styles.checkout, billing.message && { paddingTop: 0 }]}>
      <Text accessibilityLiveRegion="polite" style={[styles.status, { color: theme.muted }]}>{billing.message || (pro ? 'Pro is active' : billing.busy ? 'Connecting to Google Play…' : priceAvailable ? 'One payment · No subscriptions' : 'Purchase unavailable')}</Text>
      {pro ? <ActionButton label="Continue" onPress={onBack} theme={theme} variant="primary" buttonStyle={styles.button} textStyle={styles.buttonLabel} /> : <>
        <ActionButton label={billing.busy ? 'Connecting to Google Play…' : purchaseAvailable ? `Unlock Stimmyz Pro · ${billing.localizedPrice}` : 'Purchase unavailable'} onPress={onPurchase} theme={theme} variant="primary" disabled={!purchaseAvailable} buttonStyle={styles.button} textStyle={styles.buttonLabel} />
        <View style={styles.secondaryRow}>
          {!priceAvailable ? <ActionButton label={billing.availability === 'loading' ? 'Checking Google Play' : 'Retry price lookup'} onPress={onRetry} theme={theme} disabled={billing.busy} buttonStyle={styles.secondary} textStyle={styles.buttonLabel} /> : null}
          <ActionButton label="Restore purchase" onPress={onRestore} theme={theme} disabled={billing.busy} buttonStyle={styles.secondary} textStyle={styles.buttonLabel} />
        </View>
        <ActionButton label="Maybe later" onPress={onBack} theme={theme} variant="quiet" buttonStyle={styles.button} textStyle={styles.exitLabel} />
      </>}
    </View>
  </ScrollView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, minHeight: 0 },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6, minHeight: 44 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pageTitle: { top: 2, letterSpacing: 0.45, fontSize: 26, lineHeight: 31, fontWeight: '700', includeFontPadding: false },
  title: { top: 1.5, letterSpacing: 0.45, fontSize: 26, lineHeight: 35, fontWeight: '700', marginTop: 6, includeFontPadding: false },
  copy: { fontSize: 14, lineHeight: 21, includeFontPadding: false },
  benefits: { marginVertical: 6 },
  benefit: { paddingVertical: 16, borderBottomWidth: 1 },
  benefitTitle: { letterSpacing: 0.35, fontSize: 15, lineHeight: 20, fontWeight: '700', includeFontPadding: false, top: 0.5 },
  checkout: { marginTop: 'auto', paddingTop: 18, gap: 8 },
  status: { fontSize: 12, lineHeight: 18, includeFontPadding: false },
  button: { minHeight: 44, borderRadius: 22 },
  secondaryRow: { flexDirection: 'row', gap: 8 },
  secondary: { flex: 1, minHeight: 44, minWidth: 0, borderRadius: 22, paddingHorizontal: 8 },
  buttonLabel: { fontSize: 12, lineHeight: 16, letterSpacing: 0.25 },
  exitLabel: { fontSize: 12, fontWeight: '400' },
});
