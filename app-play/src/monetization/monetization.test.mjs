import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getEntitlementState,
  isPro,
  publishEntitlement,
  subscribeEntitlement,
} from './entitlements.ts';
import { assertNetNewCapacity, FREE_LIMITS, getEffectivePlaybackPreference, QuotaExceededError } from './limits.ts';
import { entitlementFromOfflineCache, reconcileSuccessfulPurchaseQuery, resolvePurchaseCallback, OFFLINE_PRO_GRACE_MS, PRO_PRODUCT_ID } from './billingPolicy.ts';
import { createBillingAdapter } from './billingAdapter.ts';

const free = () => publishEntitlement({ tier: 'free', status: 'verified', verifiedAt: 10 });
const pro = () => publishEntitlement({ tier: 'pro', status: 'verified', verifiedAt: 20 });

test('synchronous entitlement cache publishes confirmed changes and subscriptions detach', () => {
  free();
  const seen = [];
  const unsubscribe = subscribeEntitlement((value) => seen.push(value));
  assert.equal(isPro(), false);
  pro();
  assert.equal(isPro(), true);
  assert.equal(getEntitlementState().verifiedAt, 20);
  unsubscribe();
  free();
  assert.equal(seen.length, 1);
  assert.equal(seen[0].tier, 'pro');
});

test('free capacity limits enforce only net-new counts and preserve over-limit edits/deletes', () => {
  free();
  assert.deepEqual(FREE_LIMITS, { padsPerBoard: 24, boards: 3, librarySounds: 100 });
  for (const [kind, limit] of Object.entries(FREE_LIMITS).filter(([kind]) => kind !== 'padsPerBoard')) {
    assert.doesNotThrow(() => assertNetNewCapacity(kind, limit - 1, limit));
    assert.throws(() => assertNetNewCapacity(kind, limit, limit + 1), (error) => error instanceof QuotaExceededError && error.kind === kind);
    assert.doesNotThrow(() => assertNetNewCapacity(kind, limit + 1, limit + 1));
    assert.doesNotThrow(() => assertNetNewCapacity(kind, limit + 10, limit + 9));
  }
  assert.doesNotThrow(() => assertNetNewCapacity('padsPerBoard', 23, 24, 'board-a'));
  assert.throws(() => assertNetNewCapacity('padsPerBoard', 24, 25, 'board-a'), (error) => error instanceof QuotaExceededError && error.kind === 'padsPerBoard' && error.boardId === 'board-a' && error.current === 24 && error.next === 25 && error.limit === 24);
  assert.doesNotThrow(() => assertNetNewCapacity('padsPerBoard', 27, 27, 'legacy-board'));
  assert.doesNotThrow(() => assertNetNewCapacity('padsPerBoard', 27, 26, 'legacy-board'));
  assert.throws(() => assertNetNewCapacity('advancedPlayback', 0, 1), (error) => error instanceof QuotaExceededError && error.kind === 'advancedPlayback');
});

test('Pro removes product caps and applies saved advanced playback preferences', () => {
  pro();
  assert.doesNotThrow(() => assertNetNewCapacity('padsPerBoard', 24, 5000, 'board-a'));
  assert.doesNotThrow(() => assertNetNewCapacity('advancedPlayback', 0, 1));
  const stored = { gain: 1.7, repeat: 'loop' };
  assert.deepEqual(getEffectivePlaybackPreference(stored), stored);
  free();
  assert.deepEqual(getEffectivePlaybackPreference(stored), { gain: 1, repeat: 'once' });
  assert.deepEqual(stored, { gain: 1.7, repeat: 'loop' }, 'effective Free playback does not erase saved Pro preferences');
});

test('purchase callback grants only exact-product PURCHASED state', () => {
  assert.equal(resolvePurchaseCallback(PRO_PRODUCT_ID, 'pending', 50), null);
  assert.equal(resolvePurchaseCallback(PRO_PRODUCT_ID, 'unspecified', 50), null);
  assert.equal(resolvePurchaseCallback('other_product', 'purchased', 50), null);
  assert.deepEqual(resolvePurchaseCallback(PRO_PRODUCT_ID, 'purchased', 50), { tier: 'pro', status: 'verified', verifiedAt: 50 });
});

test('successful empty ownership reconciliation is authoritative Free', () => {
  assert.deepEqual(reconcileSuccessfulPurchaseQuery([], 100), { tier: 'free', status: 'verified', verifiedAt: 100 });
  assert.deepEqual(reconcileSuccessfulPurchaseQuery([{ productId: PRO_PRODUCT_ID, state: 'pending' }], 100), { tier: 'free', status: 'verified', verifiedAt: 100 });
  assert.deepEqual(reconcileSuccessfulPurchaseQuery([{ productId: PRO_PRODUCT_ID, state: 'purchased' }], 100), { tier: 'pro', status: 'verified', verifiedAt: 100 });
});

test('seven-day offline grace covers cold cache through the inclusive boundary and rejects rollback/expiry', () => {
  const cached = { tier: 'pro', status: 'verified', verifiedAt: 1_000 };
  assert.equal(OFFLINE_PRO_GRACE_MS, 604_800_000);
  assert.deepEqual(entitlementFromOfflineCache(cached, 1_100), { tier: 'pro', status: 'grace', verifiedAt: 1_000 });
  assert.deepEqual(entitlementFromOfflineCache(cached, 1_000 + OFFLINE_PRO_GRACE_MS), { tier: 'pro', status: 'grace', verifiedAt: 1_000 });
  assert.deepEqual(entitlementFromOfflineCache(cached, 1_001 + OFFLINE_PRO_GRACE_MS), { tier: 'free', status: 'expired', verifiedAt: 1_000 });
  assert.deepEqual(entitlementFromOfflineCache(cached, 999), { tier: 'free', status: 'unverified', verifiedAt: 1_000 }, 'future verification timestamps deny cache grace');
  assert.deepEqual(entitlementFromOfflineCache(cached, 1_100, null), { tier: 'free', status: 'unverified', verifiedAt: 1_000 }, 'explicitly disabled policy grants nothing');
  assert.deepEqual(entitlementFromOfflineCache({ ...cached, tier: 'free' }, 1_100), { tier: 'free', status: 'unverified', verifiedAt: 1_000 });
});

test('native adapter preserves grace through refreshing/unverified failure, then clears on verified Free or expiry', async () => {
  free();
  let now = 25;
  let eventListener;
  const native = {
    getBillingSnapshot: async () => ({ availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null, entitlement: { tier: 'free', status: 'unverified', verifiedAt: null } }),
    initializeBilling: async () => ({ availability: 'unavailable', localizedPrice: '€4.99', busy: false, status: 'error', message: 'offline', entitlement: { tier: 'pro', status: 'unverified', verifiedAt: 20 } }),
    purchasePro: async () => ({ status: 'pending', message: 'pending' }),
    restorePro: async () => ({ availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null, entitlement: { tier: 'free', status: 'verified', verifiedAt: 30 } }),
    retryBilling: async () => ({ availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null, entitlement: { tier: 'pro', status: 'verified', verifiedAt: now } }),
    addListener: (_name, listener) => { eventListener = listener; return { remove() { eventListener = null; } }; },
  };
  const adapter = createBillingAdapter(native, () => now);
  const unsubscribe = adapter.subscribeBilling(() => {});
  eventListener({ availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null, entitlement: { tier: 'pro', status: 'verified', verifiedAt: 20 } });
  assert.equal(isPro(), true);
  await adapter.initializeBilling();
  assert.equal(isPro(), true, 'transient refresh failure must not revoke a confirmed entitlement');
  assert.equal(getEntitlementState().status, 'grace', 'unverified refresh failure preserves bounded grace');
  eventListener({ availability: 'unavailable', localizedPrice: '€4.99', busy: false, status: 'error', message: 'still offline', entitlement: { tier: 'free', status: 'unverified', verifiedAt: null } });
  assert.equal(isPro(), true, 'repeated unverified events do not reset or clear the existing grace');
  assert.equal(getEntitlementState().verifiedAt, 20, 'the original successful ownership-check time is retained');
  await adapter.restorePro();
  assert.equal(isPro(), false, 'successful empty reconciliation is authoritative Free');
  now = 40;
  await adapter.retryBilling();
  assert.equal(isPro(), true);
  now = 40 + OFFLINE_PRO_GRACE_MS;
  eventListener({ availability: 'unavailable', localizedPrice: '€4.99', busy: false, status: 'error', message: 'refreshing at expiry', entitlement: { tier: 'free', status: 'unverified', verifiedAt: null } });
  assert.equal(isPro(), true, 'the grace boundary is inclusive even through an uncertain refresh');
  now += 1;
  eventListener({ availability: 'unavailable', localizedPrice: '€4.99', busy: false, status: 'error', message: 'grace expired', entitlement: { tier: 'free', status: 'unverified', verifiedAt: null } });
  assert.equal(isPro(), false, 'an explicitly expired bounded offline grant must turn off Pro');
  assert.equal(getEntitlementState().status, 'expired');
  unsubscribe();
});

test('newer native events win over a delayed initial cache in either entitlement direction', async () => {
  const snapshot = (tier, status, verifiedAt) => ({
    availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null,
    entitlement: { tier, status, verifiedAt },
  });
  for (const [newer, stale, expectedPro] of [
    [snapshot('free', 'verified', 950), snapshot('pro', 'grace', 500), false],
    [snapshot('pro', 'verified', 950), snapshot('free', 'verified', 500), true],
  ]) {
    free();
    let eventListener;
    let resolveInitial;
    const native = {
      getBillingSnapshot: () => new Promise((resolve) => { resolveInitial = resolve; }),
      initializeBilling: async () => newer,
      purchasePro: async () => ({ status: 'error' }),
      restorePro: async () => newer,
      retryBilling: async () => newer,
      addListener: (_name, listener) => { eventListener = listener; return { remove() { eventListener = null; } }; },
    };
    const adapter = createBillingAdapter(native, () => 1_000);
    const unsubscribe = adapter.subscribeBilling(() => {});
    eventListener(newer);
    resolveInitial(stale);
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(isPro(), expectedPro);
    assert.equal(getEntitlementState().verifiedAt, 950);
    unsubscribe();
  }
});

test('successful async native snapshot supersedes a pending initial cache read', async () => {
  free();
  let resolveInitial;
  const snapshot = (tier, status, verifiedAt) => ({
    availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null,
    entitlement: { tier, status, verifiedAt },
  });
  const native = {
    getBillingSnapshot: () => new Promise((resolve) => { resolveInitial = resolve; }),
    initializeBilling: async () => snapshot('free', 'verified', 950),
    purchasePro: async () => ({ status: 'error' }),
    restorePro: async () => snapshot('free', 'verified', 950),
    retryBilling: async () => snapshot('free', 'verified', 950),
    addListener: (_name, listener) => ({ remove() {} }),
  };
  const adapter = createBillingAdapter(native, () => 1_000);
  const unsubscribe = adapter.subscribeBilling(() => {});
  await adapter.retryBilling();
  resolveInitial(snapshot('pro', 'grace', 500));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(isPro(), false);
  assert.deepEqual(getEntitlementState(), { tier: 'free', status: 'verified', verifiedAt: 950 });
  unsubscribe();
});

test('unsubscribed initial reads cannot apply after teardown and resubscription', async () => {
  free();
  const pendingReads = [];
  let removeCount = 0;
  const snapshot = (tier, status, verifiedAt) => ({
    availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null,
    entitlement: { tier, status, verifiedAt },
  });
  const native = {
    getBillingSnapshot: () => new Promise((resolve) => { pendingReads.push(resolve); }),
    initializeBilling: async () => snapshot('free', 'verified', 950),
    purchasePro: async () => ({ status: 'error' }),
    restorePro: async () => snapshot('free', 'verified', 950),
    retryBilling: async () => snapshot('free', 'verified', 950),
    addListener: () => ({ remove() { removeCount += 1; } }),
  };
  const adapter = createBillingAdapter(native, () => 1_000);
  const unsubscribeFirst = adapter.subscribeBilling(() => {});
  unsubscribeFirst();
  const unsubscribeSecond = adapter.subscribeBilling(() => {});
  pendingReads[0](snapshot('pro', 'grace', 500));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(isPro(), false, 'the first subscription’s late cache read is ignored');
  pendingReads[1](snapshot('free', 'unverified', null));
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(getEntitlementState(), { tier: 'free', status: 'verified', verifiedAt: 10 });
  unsubscribeSecond();
  assert.equal(removeCount, 2);
});

test('an unchanged successful initial snapshot still restores a cold Pro cache', async () => {
  free();
  const initial = {
    availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null,
    entitlement: { tier: 'pro', status: 'grace', verifiedAt: 500 },
  };
  const native = {
    getBillingSnapshot: async () => initial,
    initializeBilling: async () => initial,
    purchasePro: async () => ({ status: 'error' }),
    restorePro: async () => initial,
    retryBilling: async () => initial,
    addListener: () => ({ remove() {} }),
  };
  const adapter = createBillingAdapter(native, () => 1_000);
  const unsubscribe = adapter.subscribeBilling(() => {});
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(isPro(), true);
  assert.deepEqual(getEntitlementState(), { tier: 'pro', status: 'grace', verifiedAt: 500 });
  unsubscribe();
});

test('synthetic connecting state does not invalidate a useful initial cache', async () => {
  free();
  let resolveInitial;
  let resolvePurchase;
  const initial = {
    availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null,
    entitlement: { tier: 'pro', status: 'grace', verifiedAt: 500 },
  };
  const native = {
    getBillingSnapshot: () => new Promise((resolve) => { resolveInitial = resolve; }),
    initializeBilling: async () => initial,
    purchasePro: () => new Promise((resolve) => { resolvePurchase = resolve; }),
    restorePro: async () => initial,
    retryBilling: async () => initial,
    addListener: () => ({ remove() {} }),
  };
  const adapter = createBillingAdapter(native, () => 1_000);
  const unsubscribe = adapter.subscribeBilling(() => {});
  const purchase = adapter.purchasePro();
  resolveInitial(initial);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(isPro(), true);
  resolvePurchase({ status: 'pending', message: 'Payment is pending.' });
  await purchase;
  assert.equal(isPro(), true);
  unsubscribe();
});

test('native pending and cancelled purchase results never grant Pro', async () => {
  free();
  let purchaseStatus = 'pending';
  const native = {
    getBillingSnapshot: async () => ({ availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null, entitlement: getEntitlementState() }),
    initializeBilling: async () => ({ availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null, entitlement: getEntitlementState() }),
    purchasePro: async () => ({ status: purchaseStatus, message: 'Payment not complete' }),
    restorePro: async () => ({ availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null, entitlement: getEntitlementState() }),
    retryBilling: async () => ({ availability: 'available', localizedPrice: '€4.99', busy: false, status: 'ready', message: null, entitlement: getEntitlementState() }),
    addListener: () => ({ remove() {} }),
  };
  const adapter = createBillingAdapter(native);
  const result = await adapter.purchasePro();
  assert.equal(result.status, 'pending');
  assert.equal(isPro(), false);
  purchaseStatus = 'cancelled';
  assert.equal((await adapter.purchasePro()).status, 'cancelled');
  assert.equal(isPro(), false);
});
