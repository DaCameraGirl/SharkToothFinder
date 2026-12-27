import { BILLING_ON } from '@/data/billing';
import { OwnedPurchase, PLUS } from '@/services/entitlement';
import { StoreClient } from '@/services/storeTypes';

/** The web version sells nothing. A billing test build gets a pretend store, so the screens can be tested. */
const KEY = 'pretend-store';

function pretend(): StoreClient {
  const mode = () => localStorage.getItem(`${KEY}/mode`);
  const read = () => JSON.parse(localStorage.getItem(KEY) ?? '[]') as OwnedPurchase[];
  return {
    offers: async () => {
      if (mode() === 'offline') throw new Error('offline');
      return [
        { productId: PLUS.yearly, price: 'TEST 1' },
        { productId: PLUS.lifetime, price: 'TEST 2' },
      ];
    },
    buy: async (productId) => {
      if (mode() === 'cancel') return 'cancelled';
      const pending = mode() === 'pending';
      localStorage.setItem(KEY, JSON.stringify([...read(), { productId, pending, expiresMs: null }]));
      return pending ? 'pending' : 'bought';
    },
    owned: async () => {
      if (mode() === 'offline') throw new Error('offline');
      return read();
    },
    restore: async () => undefined,
    manage: async () => undefined,
  };
}

export const store: StoreClient | null = BILLING_ON ? pretend() : null;
