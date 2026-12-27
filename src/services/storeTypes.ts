import { OwnedPurchase } from '@/services/entitlement';

export interface Offer {
  productId: string;
  /** Price text from the store, in the buyer's currency. */
  price: string;
}

export type BuyResult = 'bought' | 'pending' | 'cancelled';

export interface StoreClient {
  offers(): Promise<Offer[]>;
  buy(productId: string): Promise<BuyResult>;
  /** What this store account owns now. Throws when the store cannot be reached. */
  owned(): Promise<OwnedPurchase[]>;
  /** Asks the store to look again, for a new device or after reinstalling. */
  restore(): Promise<void>;
  manage(): Promise<void>;
}
