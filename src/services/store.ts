import { BILLING } from '@/data/billing';
import { OwnedPurchase, planFor, PLANS } from '@/services/entitlement';
import { planChange } from '@/services/storeRules';
import { StoreClient } from '@/services/storeTypes';

/**
 * The web version sells nothing. A test build gets a pretend store, so every journey can be tested.
 * `pretend-store/mode` can be ok, cancel, pending or offline. `pretend-store/trial-used` hides the trial.
 */
const KEY = 'pretend-store';
const MONTH = 30 * 86_400_000;
const PRICES = ['TEST 4.99', 'TEST 39.99', 'TEST 9.99', 'TEST 79.99'];

function pretend(): StoreClient {
  const mode = () => localStorage.getItem(`${KEY}/mode`);
  const read = () => JSON.parse(localStorage.getItem(KEY) ?? '[]') as OwnedPurchase[];
  const write = (list: OwnedPurchase[]) => localStorage.setItem(KEY, JSON.stringify(list));
  const reach = () => {
    if (mode() === 'offline') throw new Error('offline');
  };
  return {
    offers: async () => {
      reach();
      return PLANS.map((p, i) => ({
        productId: p.productId,
        price: PRICES[i]!,
        trialDays: p.period === 'yearly' && !localStorage.getItem(`${KEY}/trial-used`) ? 7 : null,
      }));
    },
    buy: async (productId, current) => {
      reach();
      if (mode() === 'cancel') return 'cancelled';
      const pending = mode() === 'pending';
      const length = planFor(productId)?.period === 'yearly' ? MONTH * 12 : MONTH;
      const bought: OwnedPurchase = {
        productId, pending, transactionId: `test-${Date.now()}`, verified: true, revoked: false, expiresMs: Date.now() + length, renews: true,
      };
      if (pending) write([...read(), bought]);
      // Like the real stores: a downgrade waits for the end of the paid time, and other changes replace the plan at once.
      else if (planChange(current, productId) === 'downgrade') write(read().map((p) => ({ ...p, renews: false })));
      else write([bought]);
      if (!pending) localStorage.setItem(`${KEY}/trial-used`, '1');
      return pending ? 'pending' : 'bought';
    },
    owned: async () => {
      reach();
      return read();
    },
    restore: async () => reach(),
    manage: async () => undefined,
    onChange: () => () => undefined,
  };
}

export const store: StoreClient | null = BILLING === 'test' ? pretend() : null;
