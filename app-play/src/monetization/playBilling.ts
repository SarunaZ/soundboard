import { requireOptionalNativeModule } from 'expo';
import { subscribeEntitlement } from './entitlements.ts';
import { createBillingAdapter, type NativeBillingBridge } from './billingAdapter.ts';
export type { BillingSnapshot, BillingResult } from './billingAdapter.ts';

const native = requireOptionalNativeModule<NativeBillingBridge>('SoundboardPlayBilling');
const adapter = createBillingAdapter(native);
export const getBillingSnapshot = adapter.getBillingSnapshot;
export const subscribeBilling = adapter.subscribeBilling;
export const initializeBilling = adapter.initializeBilling;
export const purchasePro = adapter.purchasePro;
export const restorePro = adapter.restorePro;
export const retryBilling = adapter.retryBilling;
export { subscribeEntitlement };
