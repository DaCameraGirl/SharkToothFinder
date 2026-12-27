import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkPlus, hasPlus, StoredPlus } from '@/services/entitlement';
import { store } from '@/services/store';

const KEY = '@sharktoothfinder/plus_v1';

export async function loadPlus(): Promise<StoredPlus | null> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? 'null') as StoredPlus | null;
    return saved && (saved.kind === 'yearly' || saved.kind === 'lifetime') ? saved : null;
  } catch {
    return null;
  }
}

/** Asks the store again and remembers the answer for days without a signal. */
export async function refreshPlus(known: StoredPlus | null): Promise<StoredPlus | null> {
  if (!store) return null;
  const plus = await checkPlus(() => store!.owned(), known, Date.now());
  if (plus !== known) await AsyncStorage.setItem(KEY, JSON.stringify(plus)).catch(() => undefined);
  return plus;
}

export const plusIsActive = (plus: StoredPlus | null) => hasPlus(plus, Date.now());
