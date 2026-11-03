export interface NativeBillingSnapshot {
  availability: 'loading' | 'available' | 'unavailable';
  localizedPrice: string | null;
  busy: boolean;
  status: 'idle' | 'connecting' | 'ready' | 'pending' | 'cancelled' | 'error';
  message: string | null;
  entitlement: { tier: 'free' | 'pro'; status: 'unverified' | 'refreshing' | 'verified' | 'grace' | 'expired'; verifiedAt: number | null };
}
export function getBillingSnapshot(): Promise<NativeBillingSnapshot>;
export function initializeBilling(): Promise<NativeBillingSnapshot>;
export function purchasePro(): Promise<{ status: string; message?: string | null }>;
export function restorePro(): Promise<NativeBillingSnapshot>;
export function retryBilling(): Promise<NativeBillingSnapshot>;
export function addBillingSnapshotListener(listener: (snapshot: NativeBillingSnapshot) => void): { remove(): void };
