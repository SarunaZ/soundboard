import { requireNativeModule } from 'expo-modules-core';

const nativeModule = requireNativeModule('SoundboardPlayBilling');

export const getBillingSnapshot = () => nativeModule.getBillingSnapshot();
export const initializeBilling = () => nativeModule.initializeBilling();
export const purchasePro = () => nativeModule.purchasePro();
export const restorePro = () => nativeModule.restorePro();
export const retryBilling = () => nativeModule.retryBilling();
export const addBillingSnapshotListener = (listener) => nativeModule.addListener('onBillingSnapshot', listener);
