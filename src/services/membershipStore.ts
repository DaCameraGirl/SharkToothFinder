import AsyncStorage from '@react-native-async-storage/async-storage';
import { checkMembership, Membership, readMembership } from '@/services/entitlement';
import { store } from '@/services/store';

const KEY = '@sharktoothfinder/membership_v1';

export const loadMembership = async (): Promise<Membership | null> =>
  readMembership(await AsyncStorage.getItem(KEY).catch(() => null));

/** Asks the store again and remembers the answer for days without a signal. */
export async function refreshMembership(known: Membership | null): Promise<Membership | null> {
  if (!store) return null;
  const next = await checkMembership(() => store!.owned(), known, Date.now());
  if (next !== known) await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}
