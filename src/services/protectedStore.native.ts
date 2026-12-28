import * as SecureStore from 'expo-secure-store';

/**
 * The phone's protected storage: the iPhone keychain, and Android's hardware-backed keystore. The rest of the app's
 * storage can be edited in a copied backup or on an unlocked phone, so a membership is never read from there.
 */
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const readProtected = (key: string): Promise<string | null> => SecureStore.getItemAsync(key, OPTIONS);
export const writeProtected = (key: string, value: string): Promise<void> => SecureStore.setItemAsync(key, value, OPTIONS);
