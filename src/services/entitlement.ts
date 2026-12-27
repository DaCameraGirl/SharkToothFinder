/** Rules for the two memberships. No store code here, so every rule can be tested. */

export type Tier = 'none' | 'plus' | 'pro';
export type Period = 'monthly' | 'yearly';
export interface Plan {
  productId: string;
  tier: 'plus' | 'pro';
  period: Period;
}

/** Nothing exists in either store yet, see docs/BILLING_SETUP.md. */
const plan = (tier: Plan['tier'], period: Period): Plan => ({
  productId: `com.dacameragirl.sharktoothfinder.${tier}.${period}`,
  tier,
  period,
});
export const PLANS: readonly Plan[] = [plan('plus', 'monthly'), plan('plus', 'yearly'), plan('pro', 'monthly'), plan('pro', 'yearly')];
export const planFor = (productId: string | null | undefined) => PLANS.find((p) => p.productId === productId) ?? null;

const NEEDS = {
  scan: 'plus',
  saveNew: 'plus',
  measure: 'plus',
  compare: 'plus',
  identify: 'pro',
  library: 'pro',
  analyze: 'pro',
  records: 'pro',
  maps: 'pro',
  insights: 'pro',
  reports: 'pro',
} as const satisfies Record<string, 'plus' | 'pro'>;
export type Feature = keyof typeof NEEDS;

const RANK: Record<Tier, number> = { none: 0, plus: 1, pro: 2 };
export const neededTier = (feature: Feature) => NEEDS[feature];
/** Saved finds are not a feature: opening, editing, exporting, restoring and deleting them is never asked about here. */
export const allows = (tier: Tier, feature: Feature) => RANK[tier] >= RANK[NEEDS[feature]];

const DAY = 86_400_000;
/** A renewal cannot be seen without a signal, so a paid period runs on this long until the store can be asked. */
export const GRACE_AFTER_END_MS = 7 * DAY;
/** Google gives the app no end date, so without a signal its last answer counts this long. */
export const GRACE_WITHOUT_END_MS = 30 * DAY;

export interface OwnedPurchase {
  productId: string;
  transactionId: string;
  /** Waiting for approval or payment. */
  pending: boolean;
  /** The store's signature was checked. */
  verified: boolean;
  /** Refunded, revoked, replaced by an upgrade, or on hold because a payment failed. */
  revoked: boolean;
  /** Null when the store gives no end date. Google lists only subscriptions that are still active. */
  expiresMs: number | null;
  /** False once it was cancelled. Null when the store does not say. */
  renews: boolean | null;
}

export interface Membership {
  tier: 'plus' | 'pro';
  productId: string;
  expiresMs: number | null;
  renews: boolean | null;
  checkedMs: number;
}

/** What the store's list is worth right now: the highest tier that is paid, verified and not over. */
export function membershipFrom(owned: OwnedPurchase[], nowMs: number): Membership | null {
  // The same transaction can be listed twice. If any copy is refunded, all of them are.
  const refunded = new Set(owned.filter((p) => p.revoked).map((p) => p.transactionId));
  const valid = owned.flatMap((p) => {
    const found = planFor(p.productId);
    const usable = !p.pending && p.verified && !refunded.has(p.transactionId) && (p.expiresMs === null || p.expiresMs > nowMs);
    return found && usable ? [{ ...p, tier: found.tier }] : [];
  });
  valid.sort((a, b) => RANK[b.tier] - RANK[a.tier] || (b.expiresMs ?? Infinity) - (a.expiresMs ?? Infinity) || 0);
  const best = valid[0];
  return best ? { tier: best.tier, productId: best.productId, expiresMs: best.expiresMs, renews: best.renews, checkedMs: nowMs } : null;
}

/** Asks the store. If it cannot be reached, the last known answer stays. */
export async function checkMembership(
  owned: () => Promise<OwnedPurchase[]>,
  known: Membership | null,
  nowMs: number
): Promise<Membership | null> {
  let list: OwnedPurchase[];
  try {
    list = await owned();
  } catch {
    return known;
  }
  const found = membershipFrom(list, nowMs);
  if (found || !known) return found;
  // An iPhone without a signal answers from its own records, and leaves out a plan whose renewal it has not seen.
  // So a plan that was going to renew keeps its days of grace, unless the store has a record that it is over.
  const ended = known.expiresMs !== null && nowMs >= known.expiresMs && known.renews !== false;
  const unsure = ended && !list.some((p) => p.revoked || p.productId === known.productId);
  return unsure && activeTier(known, nowMs) !== 'none' ? known : null;
}

export function activeTier(m: Membership | null, nowMs: number): Tier {
  if (!m) return 'none';
  // A clock set back would make a membership last for ever.
  if (nowMs < m.checkedMs - DAY) return 'none';
  const until = m.expiresMs === null ? m.checkedMs + GRACE_WITHOUT_END_MS : m.expiresMs + GRACE_AFTER_END_MS;
  return nowMs < until ? m.tier : 'none';
}

/** Rebuilds a stored answer from known fields only. */
export function readMembership(raw: string | null): Membership | null {
  try {
    const m = JSON.parse(raw ?? 'null') as Partial<Membership> | null;
    const known = planFor(m?.productId);
    if (!m || !known || typeof m.checkedMs !== 'number') return null;
    return {
      tier: known.tier,
      productId: known.productId,
      expiresMs: typeof m.expiresMs === 'number' ? m.expiresMs : null,
      renews: typeof m.renews === 'boolean' ? m.renews : null,
      checkedMs: m.checkedMs,
    };
  } catch {
    return null;
  }
}

/** Something was refused because the membership does not cover it. The message is shown to the user. */
export class MembershipError extends Error {}
