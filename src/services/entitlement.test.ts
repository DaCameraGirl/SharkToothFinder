import { describe, expect, it } from 'vitest';
import { checkPlus, FREE_FINDS, hasPlus, maySaveNew, OwnedPurchase, PLUS, StoredPlus } from '@/services/entitlement';

const day = 86_400_000;
const now = Date.parse('2027-03-01T12:00:00Z');
const bought = (productId: string, more: Partial<OwnedPurchase> = {}): OwnedPurchase => ({ productId, pending: false, expiresMs: null, ...more });
const saved = (more: Partial<StoredPlus> = {}): StoredPlus => ({ kind: 'yearly', expiresMs: null, checkedMs: now - day, ...more });

describe('Plus', () => {
  it('counts a finished purchase, not a pending or unknown one', async () => {
    expect((await checkPlus(async () => [bought(PLUS.yearly)], null, now))?.kind).toBe('yearly');
    expect(await checkPlus(async () => [bought(PLUS.lifetime, { pending: true })], null, now)).toBeNull();
    expect(await checkPlus(async () => [bought('something.else')], null, now)).toBeNull();
  });

  it('prefers the one-time purchase, which never ends', async () => {
    const plus = await checkPlus(async () => [bought(PLUS.yearly, { expiresMs: now + day }), bought(PLUS.lifetime)], null, now);
    expect(plus).toMatchObject({ kind: 'lifetime', expiresMs: null });
  });

  it('ends after a refund or expiry, once the store says so', async () => {
    expect(await checkPlus(async () => [], saved(), now)).toBeNull();
    expect(await checkPlus(async () => [bought(PLUS.yearly, { expiresMs: now - day })], saved(), now)).toBeNull();
  });

  it('keeps the last known purchase when the store cannot be reached', async () => {
    const offline = async () => { throw new Error('offline'); };
    expect(await checkPlus(offline, saved(), now)).toEqual(saved());
    expect(hasPlus(saved({ expiresMs: now + day }), now)).toBe(true);
    // A renewal cannot be seen offline, so a week passes before the end date counts.
    expect(hasPlus(saved({ expiresMs: now - 2 * day }), now)).toBe(true);
    expect(hasPlus(saved({ expiresMs: now - 8 * day }), now)).toBe(false);
    expect(hasPlus(saved({ kind: 'lifetime', checkedMs: now - 900 * day }), now)).toBe(true);
  });
});

describe('free limit', () => {
  it('does not exist while billing is off', () => {
    expect(maySaveNew({ billingOn: false, plus: false, finds: 10_000 })).toBe(true);
  });

  it('stops only new saves, and only without Plus', () => {
    expect(maySaveNew({ billingOn: true, plus: false, finds: FREE_FINDS - 1 })).toBe(true);
    expect(maySaveNew({ billingOn: true, plus: false, finds: FREE_FINDS })).toBe(false);
    expect(maySaveNew({ billingOn: true, plus: true, finds: 10_000 })).toBe(true);
  });
});
