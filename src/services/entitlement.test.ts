import { describe, expect, it } from 'vitest';
import { activeTier, allows, checkMembership, Feature, Membership, membershipFrom, OwnedPurchase, PLANS, planFor, readMembership } from '@/services/entitlement';

const day = 86_400_000;
const now = Date.parse('2027-03-01T12:00:00Z');
const id = (tier: string, period: string) => `com.dacameragirl.sharktoothfinder.${tier}.${period}`;
const bought = (tier: string, more: Partial<OwnedPurchase> = {}): OwnedPurchase => ({
  productId: id(tier, 'monthly'), transactionId: `t-${tier}`, pending: false, verified: true, revoked: false, expiresMs: now + 10 * day, renews: true, ...more,
});
const saved = (more: Partial<Membership> = {}): Membership => ({
  tier: 'pro', productId: id('pro', 'yearly'), expiresMs: now + day, renews: true, checkedMs: now - day, ...more,
});

describe('plans', () => {
  it('sells Plus and Pro by month and by year, and nothing for life', () => {
    expect(PLANS.map((p) => p.productId)).toEqual([id('plus', 'monthly'), id('plus', 'yearly'), id('pro', 'monthly'), id('pro', 'yearly')]);
    expect(planFor(id('plus', 'lifetime'))).toBeNull();
  });

  it('gives Pro everything in Plus, and gives nobody anything without a membership', () => {
    const plus: Feature[] = ['scan', 'saveNew', 'measure', 'compare'];
    const pro: Feature[] = ['identify', 'library', 'analyze', 'records', 'maps', 'insights', 'reports'];
    for (const f of plus) expect([allows('none', f), allows('plus', f), allows('pro', f)]).toEqual([false, true, true]);
    for (const f of pro) expect([allows('none', f), allows('plus', f), allows('pro', f)]).toEqual([false, false, true]);
  });
});

describe('what the store list is worth', () => {
  it('counts only finished, verified purchases of a known plan', () => {
    expect(membershipFrom([bought('plus')], now)?.tier).toBe('plus');
    for (const bad of [{ pending: true }, { verified: false }, { revoked: true }, { expiresMs: now }, { productId: 'something.else' }]) {
      expect(membershipFrom([bought('pro', bad)], now)).toBeNull();
    }
  });

  it('picks Pro over Plus while an upgrade settles, whatever the order', () => {
    const both = [bought('plus', { expiresMs: now + 300 * day }), bought('pro')];
    expect(membershipFrom(both, now)?.tier).toBe('pro');
    expect(membershipFrom(both.reverse(), now)?.tier).toBe('pro');
  });

  it('keeps Pro until its paid time ends after a downgrade', () => {
    const list = [bought('pro', { expiresMs: now + 5 * day, renews: false })];
    expect(membershipFrom(list, now)).toMatchObject({ tier: 'pro', renews: false });
    expect(membershipFrom([...list, bought('plus', { expiresMs: now + 40 * day })], now + 6 * day)?.tier).toBe('plus');
  });

  it('is not fooled by a refunded transaction that is listed twice', () => {
    expect(membershipFrom([bought('pro'), bought('pro', { revoked: true })], now)).toBeNull();
    expect(membershipFrom([bought('pro'), bought('pro')], now)?.tier).toBe('pro');
  });
});

describe('asking the store', () => {
  const offline = async () => { throw new Error('offline'); };

  it('ends after a refund, an expiry or a change of store account, once the store says so', async () => {
    expect(await checkMembership(async () => [], saved(), now)).toBeNull();
  });

  it('keeps the days of grace when an iPhone without a signal lists nothing after the end date', async () => {
    const over = saved({ expiresMs: now - day });
    expect(await checkMembership(async () => [], over, now)).toEqual(over);
    expect(await checkMembership(async () => [], saved({ expiresMs: now - 7 * day }), now)).toBeNull();
    expect(await checkMembership(async () => [], { ...over, renews: false }, now)).toBeNull();
    expect(await checkMembership(async () => [bought('pro', { productId: over.productId, expiresMs: now - day })], over, now)).toBeNull();
    expect(await checkMembership(async () => [bought('plus', { revoked: true })], over, now)).toBeNull();
  });

  it('keeps the last answer when the store cannot be reached', async () => {
    expect(await checkMembership(offline, saved(), now)).toEqual(saved());
    expect(await checkMembership(offline, null, now)).toBeNull();
  });

  it('runs on for a week after the end date without a signal, not longer', () => {
    expect(activeTier(saved({ expiresMs: now - 6 * day }), now)).toBe('pro');
    expect(activeTier(saved({ expiresMs: now - 7 * day }), now)).toBe('none');
    expect(activeTier(null, now)).toBe('none');
  });

  it('trusts an answer without an end date for 30 days', () => {
    expect(activeTier(saved({ expiresMs: null, checkedMs: now - 29 * day }), now)).toBe('pro');
    expect(activeTier(saved({ expiresMs: null, checkedMs: now - 30 * day }), now)).toBe('none');
  });

  it('does not last longer because the clock was set back', () => {
    expect(activeTier(saved({ checkedMs: now + 2 * day }), now)).toBe('none');
    expect(activeTier(saved({ checkedMs: now + day / 2 }), now)).toBe('pro');
  });

  it('takes the tier from the product, not from the stored word', () => {
    expect(readMembership(JSON.stringify({ ...saved(), productId: id('plus', 'monthly'), tier: 'pro' }))?.tier).toBe('plus');
    for (const bad of [null, 'x', '{}', '[]', JSON.stringify({ ...saved(), productId: 'lifetime' })]) expect(readMembership(bad)).toBeNull();
  });
});
