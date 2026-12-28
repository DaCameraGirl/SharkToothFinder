import { OwnedPurchase } from '@/services/entitlement';

export interface Offer {
  productId: string;
  /** Regular price from the store, in the buyer's currency. */
  price: string;
  /** Days free first, only when the store says this person can have them. */
  trialDays: number | null;
}

export type BuyResult = 'bought' | 'pending' | 'cancelled';

export interface StoreClient {
  offers(): Promise<Offer[]>;
  /** `current` is the plan that is replaced, if there is one. */
  buy(productId: string, current: string | null): Promise<BuyResult>;
  /** What this store account owns now. Throws when the store cannot be reached. */
  owned(): Promise<OwnedPurchase[]>;
  /** Asks the store to look again, for a new device or after reinstalling. */
  restore(): Promise<void>;
  manage(current: string | null): Promise<void>;
  /** Calls back when the store reports a purchase, for example one a parent approved later. */
  onChange(changed: () => void): () => void;
}
