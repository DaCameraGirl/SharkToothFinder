import { beforeEach, describe, expect, it, vi } from 'vitest';
import { activeTier, OwnedPurchase } from '@/services/entitlement';

const open = new Map<string, string>(); // storage that anyone with the phone or browser can edit
const kept = new Map<string, string>(); // the phone's protected storage
const owned = vi.fn<() => Promise<OwnedPurchase[]>>();
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async (k: string) => open.get(k) ?? null, setItem: async (k: string, v: string) => void open.set(k, v) } }));
vi.mock('@/services/protectedStore', () => ({ readProtected: async (k: string) => kept.get(k) ?? null, writeProtected: async (k: string, v: string) => void kept.set(k, v) }));
vi.mock('@/services/store', () => ({ store: { owned: () => owned() } }));
import { loadMembership, refreshMembership } from '@/services/membershipStore';

const id = 'com.dacameragirl.sharktoothfinder.pro.yearly';
const bought: OwnedPurchase = { productId: id, transactionId: 't', pending: false, verified: true, revoked: false, expiresMs: Date.now() + 9e9, renews: true };

describe('where a membership comes from', () => {
  beforeEach(() => {
    open.clear();
    kept.clear();
  });

  it('ignores a membership written into ordinary storage, with and without a signal', async () => {
    const forged = JSON.stringify({ tier: 'pro', productId: id, expiresMs: Date.now() + 9e12, renews: true, checkedMs: Date.now() });
    for (const key of ['@sharktoothfinder/membership_v1', 'sharktoothfinder.membership', 'membership']) open.set(key, forged);
    owned.mockRejectedValue(new Error('offline'));
    expect(await loadMembership()).toBeNull();
    expect(activeTier(await refreshMembership(await loadMembership()), Date.now())).toBe('none');
    owned.mockResolvedValue([]);
    expect(await refreshMembership(null)).toBeNull();
  });

  it('remembers a verified purchase in protected storage only, for days without a signal', async () => {
    owned.mockResolvedValue([bought]);
    await refreshMembership(null);
    expect(open.size).toBe(0);
    owned.mockRejectedValue(new Error('offline'));
    expect(activeTier(await refreshMembership(await loadMembership()), Date.now())).toBe('pro');
  });

  it('does not remember a purchase whose signature is wrong', async () => {
    owned.mockResolvedValue([{ ...bought, verified: false }]);
    expect(await refreshMembership(null)).toBeNull();
    expect(await loadMembership()).toBeNull();
  });
});
