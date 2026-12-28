import { checkMembership, Membership, readMembership } from '@/services/entitlement';
import { readProtected, writeProtected } from '@/services/protectedStore';
import { store } from '@/services/store';

const KEY = 'sharktoothfinder.membership';

export const loadMembership = async (): Promise<Membership | null> => readMembership(await readProtected(KEY).catch(() => null));

/** Asks the store again and remembers the answer for days without a signal. */
export async function refreshMembership(known: Membership | null): Promise<Membership | null> {
  if (!store) return null;
  const next = await checkMembership(() => store!.owned(), known, Date.now());
  if (next !== known) await writeProtected(KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}
