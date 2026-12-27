import { planFor } from '@/services/entitlement';
import { Offer } from '@/services/storeTypes';

/** Decisions about store data, kept apart from the store itself so they can be tested. */

/** Something the person needs to know. The message is shown as it is. */
export class StoreError extends Error {}

/** Whether a plan renews. The library's plain yes or no says no when the store did not tell, so it is not used. */
export function renews(p: { renewalInfoIOS?: { willAutoRenew: boolean } | null; autoRenewingAndroid?: boolean | null }): boolean | null {
  return p.renewalInfoIOS?.willAutoRenew ?? p.autoRenewingAndroid ?? null;
}

export type PlanChange = 'new' | 'same' | 'upgrade' | 'downgrade' | 'period';

export function planChange(current: string | null, next: string): PlanChange {
  const from = planFor(current);
  const to = planFor(next);
  if (!from || !to) return 'new';
  if (from.productId === to.productId) return 'same';
  if (from.tier !== to.tier) return to.tier === 'pro' ? 'upgrade' : 'downgrade';
  return 'period';
}

/** Google needs to be told how one plan replaces another. Apple decides this from the order of the plans. */
export function replacementMode(change: PlanChange) {
  if (change === 'upgrade') return 'charge-prorated-price' as const;
  return change === 'downgrade' ? ('deferred' as const) : ('with-time-proration' as const);
}

/** "P1W" and "P7D" are both seven days. Null for anything unusual. */
export function periodDays(iso: string | null | undefined): number | null {
  const m = /^P(\d+)([DWMY])$/.exec(iso ?? '');
  return m ? Number(m[1]) * { D: 1, W: 7, M: 30, Y: 365 }[m[2] as 'D' | 'W' | 'M' | 'Y'] : null;
}

interface Phase {
  billingPeriod: string;
  formattedPrice: string;
  priceAmountMicros: string;
}
export interface GoogleOffer {
  offerTokenAndroid?: string | null;
  pricingPhasesAndroid?: { pricingPhaseList: Phase[] } | null;
}

/**
 * Google lists the plan itself and each offer this person can have. The first price of a trial
 * offer is "Free", so the regular price is always read from the last phase.
 */
export function readGoogleOffers(productId: string, list: GoogleOffer[]) {
  const usable = list.flatMap((o) => {
    const phases = o.pricingPhasesAndroid?.pricingPhaseList ?? [];
    const last = phases[phases.length - 1];
    if (!o.offerTokenAndroid || !last) return [];
    const free = phases.length > 1 && Number(phases[0]!.priceAmountMicros) === 0;
    return [{ token: o.offerTokenAndroid, price: last.formattedPrice, trialDays: free ? periodDays(phases[0]!.billingPeriod) : null, phases: phases.length }];
  });
  const regular = usable.find((o) => o.phases === 1) ?? null;
  const trial = usable.find((o) => o.trialDays !== null) ?? null;
  const shown = regular ?? trial;
  const offer: Offer | null = shown && { productId, price: shown.price, trialDays: trial?.trialDays ?? null };
  return { offer, regularToken: regular?.token ?? null, trialToken: trial?.token ?? null };
}

const UNIT_DAYS: Record<string, number> = { day: 1, week: 7, month: 30, year: 365 };

export interface AppleIntro {
  mode: string;
  unit?: string | null;
  count?: string | number | null;
}

/** Apple describes the trial to everyone, so whether this person can have it is asked separately. */
export function appleTrialDays(intro: AppleIntro, eligible: boolean): number | null {
  const unit = UNIT_DAYS[intro.unit ?? ''];
  const days = unit ? unit * Math.max(1, Number(intro.count ?? 1) || 1) : null;
  return eligible && intro.mode === 'free-trial' ? days : null;
}
