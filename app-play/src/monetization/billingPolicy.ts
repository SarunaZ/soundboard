import type { EntitlementState } from './entitlements.ts';

export const PRO_PRODUCT_ID = 'stimmyz_pro_lifetime';
export const OFFLINE_PRO_GRACE_MS = 7 * 24 * 60 * 60 * 1_000;

export interface PlayPurchaseRecord {
  productId: string;
  state: 'purchased' | 'pending' | 'unspecified';
}

/** A successful Play query is authoritative, including an empty result. */
export function reconcileSuccessfulPurchaseQuery(purchases: readonly PlayPurchaseRecord[], now = Date.now()): EntitlementState {
  const ownsPro = purchases.some((purchase) => purchase.productId === PRO_PRODUCT_ID && purchase.state === 'purchased');
  return { tier: ownsPro ? 'pro' : 'free', status: 'verified', verifiedAt: now };
}

/** Only a verified, exact-product PURCHASED result can grant; pending/cancel/error cannot. */
export function resolvePurchaseCallback(
  productId: string,
  state: PlayPurchaseRecord['state'],
  now = Date.now(),
): EntitlementState | null {
  if (productId !== PRO_PRODUCT_ID || state !== 'purchased') return null;
  return { tier: 'pro', status: 'verified', verifiedAt: now };
}

/**
 * Offline Pro is allowed for seven days after the last successful Play SDK
 * ownership check. This timestamp is local SDK reconciliation time, not a
 * claim that a remote Google server verified the purchase at that instant.
 */
export function entitlementFromOfflineCache(
  cached: EntitlementState,
  now: number,
  approvedGraceMs: number | null = OFFLINE_PRO_GRACE_MS,
): EntitlementState {
  if (approvedGraceMs === null || !Number.isFinite(approvedGraceMs) || approvedGraceMs <= 0 ||
      cached.tier !== 'pro' || cached.status === 'expired' || cached.verifiedAt === null ||
      !Number.isFinite(cached.verifiedAt) || !Number.isFinite(now) || now < cached.verifiedAt) {
    return { tier: 'free', status: 'unverified', verifiedAt: cached.verifiedAt };
  }
  if (now - cached.verifiedAt > approvedGraceMs) {
    return { tier: 'free', status: 'expired', verifiedAt: cached.verifiedAt };
  }
  return { tier: 'pro', status: 'grace', verifiedAt: cached.verifiedAt };
}
