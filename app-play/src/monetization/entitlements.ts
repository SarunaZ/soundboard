/** The runtime view is memory-only; billing and cache I/O happen asynchronously. */
export type EntitlementTier = 'free' | 'pro';
export type EntitlementStatus = 'unverified' | 'refreshing' | 'verified' | 'grace' | 'expired';

export interface EntitlementState {
  tier: EntitlementTier;
  status: EntitlementStatus;
  verifiedAt: number | null;
}

let state: EntitlementState = { tier: 'free', status: 'unverified', verifiedAt: null };
const listeners = new Set<(next: EntitlementState) => void>();

/** Synchronous cached read. This function never performs I/O or starts billing. */
export function isPro(): boolean {
  return state.tier === 'pro';
}

export function getEntitlementState(): EntitlementState {
  return { ...state };
}

export function subscribeEntitlement(listener: (next: EntitlementState) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Internal adapter hook: only the native billing bridge may publish verified state. */
export function publishEntitlement(next: EntitlementState): void {
  if (next.tier !== 'pro' && next.tier !== 'free') return;
  if (!['unverified', 'refreshing', 'verified', 'grace', 'expired'].includes(next.status)) return;
  state = { tier: next.tier, status: next.status, verifiedAt: Number.isFinite(next.verifiedAt) ? next.verifiedAt : null };
  for (const listener of [...listeners]) listener({ ...state });
}

