import { getEntitlementState, publishEntitlement, type EntitlementState } from './entitlements.ts';
import { entitlementFromOfflineCache, OFFLINE_PRO_GRACE_MS } from './billingPolicy.ts';

export interface BillingSnapshot {
  availability: 'loading' | 'available' | 'unavailable';
  localizedPrice: string | null;
  busy: boolean;
  status: 'idle' | 'connecting' | 'ready' | 'pending' | 'cancelled' | 'error' | 'unavailable';
  message: string | null;
  entitlement: EntitlementState;
}

export type BillingResult =
  | { status: 'success'; message: string | null }
  | { status: 'pending'; message: string | null }
  | { status: 'cancelled'; message: string | null }
  | { status: 'unavailable'; message: string | null }
  | { status: 'error'; message: string | null };

export interface NativeBillingBridge {
  getBillingSnapshot(): Promise<BillingSnapshot>;
  initializeBilling(): Promise<BillingSnapshot>;
  purchasePro(): Promise<{ status: string; message?: string | null }>;
  restorePro(): Promise<BillingSnapshot>;
  retryBilling(): Promise<BillingSnapshot>;
  addListener(eventName: 'onBillingSnapshot', listener: (snapshot: BillingSnapshot) => void): { remove(): void };
}

/** Factory exposed for deterministic adapter tests with a native-module double. */
export function createBillingAdapter(native: NativeBillingBridge | null, now: () => number = Date.now) {
  let snapshot: BillingSnapshot = {
    availability: native ? 'loading' : 'unavailable', localizedPrice: null, busy: false,
    status: native ? 'idle' : 'unavailable',
    message: native ? null : 'Google Play Billing is available only in the Android Play app.',
    entitlement: getEntitlementState(),
  };
  const listeners = new Set<(next: BillingSnapshot) => void>();
  let nativeSubscription: { remove(): void } | null = null;
  let nativeSubscriptionGeneration = 0;
  let nativeSnapshotVersion = 0;

  const notify = () => { for (const listener of [...listeners]) listener(getBillingSnapshot()); };
  function applySnapshot(next: BillingSnapshot): void {
    const incoming = next.entitlement ?? getEntitlementState();
    const current = getEntitlementState();
    // Verified-Free is authoritative. An expired native grace result also
    // clears Pro. Uncertain refresh events retain Pro only inside the same
    // seven-day policy window as cold-start cache evaluation.
    let entitlement: EntitlementState;
    if (incoming.status === 'expired') {
      entitlement = { tier: 'free', status: 'expired', verifiedAt: incoming.verifiedAt ?? current.verifiedAt };
    } else if (incoming.tier === 'free' && incoming.status === 'verified') {
      entitlement = { tier: 'free', status: 'verified', verifiedAt: incoming.verifiedAt };
    } else if (incoming.tier === 'pro' && incoming.status === 'verified') {
      const verificationTime = incoming.verifiedAt;
      if (verificationTime !== null && Number.isFinite(verificationTime) && verificationTime <= now()) {
        entitlement = { tier: 'pro', status: 'verified', verifiedAt: verificationTime };
      } else if (current.tier === 'pro') {
        entitlement = entitlementFromOfflineCache(current, now(), OFFLINE_PRO_GRACE_MS);
      } else {
        entitlement = { tier: 'free', status: 'unverified', verifiedAt: current.verifiedAt };
      }
    } else if (incoming.tier === 'pro' && incoming.status === 'grace') {
      entitlement = entitlementFromOfflineCache(incoming, now(), OFFLINE_PRO_GRACE_MS);
    } else if (current.tier === 'pro') {
      entitlement = entitlementFromOfflineCache(current, now(), OFFLINE_PRO_GRACE_MS);
    } else if (current.status === 'verified') {
      entitlement = { tier: 'free', status: 'verified', verifiedAt: current.verifiedAt };
    } else {
      entitlement = { tier: 'free', status: incoming.status, verifiedAt: incoming.verifiedAt ?? current.verifiedAt };
    }
    publishEntitlement(entitlement);
    snapshot = { ...next, entitlement: getEntitlementState() };
    notify();
  }
  function applyNativeSnapshot(next: BillingSnapshot): void {
    nativeSnapshotVersion += 1;
    applySnapshot(next);
  }
  function getBillingSnapshot(): BillingSnapshot { return { ...snapshot, entitlement: { ...snapshot.entitlement } }; }
  function subscribeBilling(listener: (next: BillingSnapshot) => void): () => void {
    listeners.add(listener);
    listener(getBillingSnapshot());
    if (native && !nativeSubscription) {
      const generation = ++nativeSubscriptionGeneration;
      const versionAtReadStart = nativeSnapshotVersion;
      nativeSubscription = native.addListener('onBillingSnapshot', applyNativeSnapshot);
      void native.getBillingSnapshot().then((initial) => {
        if (nativeSubscriptionGeneration !== generation || !nativeSubscription || listeners.size === 0 || nativeSnapshotVersion !== versionAtReadStart) return;
        applyNativeSnapshot(initial);
      }).catch(() => undefined);
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        nativeSubscription?.remove();
        nativeSubscription = null;
        nativeSubscriptionGeneration += 1;
      }
    };
  }
  const unavailable = (): BillingResult => ({ status: 'unavailable', message: 'Google Play Billing is not available in this build.' });
  const nativeResult = (value: { status?: string; message?: string | null }): BillingResult => {
    if (value.status === 'success' || value.status === 'pending' || value.status === 'cancelled' || value.status === 'unavailable') return { status: value.status, message: value.message ?? null };
    return { status: 'error', message: value.message ?? 'Google Play Billing could not complete the request.' };
  };
  async function initializeBilling(): Promise<void> {
    if (!native) return;
    applySnapshot({ ...snapshot, status: 'connecting', availability: 'loading', entitlement: { ...snapshot.entitlement, status: 'refreshing' } });
    try { applyNativeSnapshot(await native.initializeBilling()); }
    catch { applySnapshot({ ...snapshot, availability: 'unavailable', status: 'error', message: 'Could not connect to Google Play Billing.', entitlement: { ...snapshot.entitlement, status: 'unverified' } }); }
  }
  async function purchasePro(): Promise<BillingResult> {
    if (!native) return unavailable();
    if (snapshot.busy) return { status: 'error', message: 'A Google Play Billing action is already running.' };
    applySnapshot({ ...snapshot, busy: true, status: 'connecting', message: null });
    try { return nativeResult(await native.purchasePro()); }
    catch { return { status: 'error', message: 'Google Play could not complete the purchase. Try again.' }; }
    finally { if (snapshot.busy) applySnapshot({ ...snapshot, busy: false }); }
  }
  async function refresh(operation: 'restore' | 'retry'): Promise<BillingResult> {
    if (!native) return unavailable();
    applySnapshot({ ...snapshot, busy: true, status: 'connecting', message: null });
    try {
      const next = operation === 'restore' ? await native.restorePro() : await native.retryBilling();
      applyNativeSnapshot(next);
      return next.status === 'error' || next.availability === 'unavailable'
        ? { status: 'error', message: next.message }
        : { status: 'success', message: next.message };
    } catch { return { status: 'error', message: 'Could not check Google Play purchases. Try again.' }; }
    finally { if (snapshot.busy) applySnapshot({ ...snapshot, busy: false }); }
  }
  return {
    getBillingSnapshot,
    subscribeBilling,
    initializeBilling,
    purchasePro,
    restorePro: () => refresh('restore'),
    retryBilling: () => refresh('retry'),
  };
}
