/**
 * Internal QA build-only billing adapter. This module is copied over
 * playBilling.ts only in free/paid QA stages; it is excluded from prod stages.
 * It holds no persistent entitlement and never calls Google Play Billing.
 */
import { publishEntitlement, subscribeEntitlement, type EntitlementTier } from './entitlements.ts';
import type { BillingResult, BillingSnapshot } from './billingAdapter.ts';

const mode = process.env.EXPO_PUBLIC_SOUNDBOARD_PLAY_BUILD_MODE;
if (mode !== 'free' && mode !== 'paid') {
  throw new Error('QA entitlement adapter is restricted to explicit free/paid QA builds.');
}
const tier: EntitlementTier = mode === 'paid' ? 'pro' : 'free';
export const QA_ADAPTER_MARKER = 'STIMMYZ_INTERNAL_QA_ADAPTER';
const entitlement = { tier, status: 'unverified' as const, verifiedAt: null };
publishEntitlement(entitlement);

let snapshot: BillingSnapshot = {
  availability: 'unavailable', localizedPrice: null, busy: false,
  status: 'unavailable',
  message: `${QA_ADAPTER_MARKER}: Internal QA entitlement simulation. Google Play Billing is not used.`,
  entitlement,
};
const listeners = new Set<(next: BillingSnapshot) => void>();
const read = (): BillingSnapshot => ({ ...snapshot, entitlement: { ...snapshot.entitlement } });
const notify = () => { for (const listener of [...listeners]) listener(read()); };

export const getBillingSnapshot = read;
export function subscribeBilling(listener: (next: BillingSnapshot) => void): () => void {
  listeners.add(listener);
  listener(read());
  return () => { listeners.delete(listener); };
}
export { subscribeEntitlement };
export async function initializeBilling(): Promise<void> { snapshot = { ...snapshot, entitlement }; notify(); }
const result: BillingResult = { status: 'unavailable', message: 'Purchases are disabled in internal QA builds.' };
export async function purchasePro(): Promise<BillingResult> { return result; }
export async function restorePro(): Promise<BillingResult> { return result; }
export async function retryBilling(): Promise<BillingResult> { return result; }
