import type { Product, ProductSubscription, Purchase } from 'expo-iap';
import { BILLING_ON } from '@/data/billing';
import { PLUS } from '@/services/entitlement';
import { BuyResult, StoreClient } from '@/services/storeTypes';

/** App Store and Google Play. Not even loaded unless this is a billing test build. */
function connect(): StoreClient {
  const iap = require('expo-iap') as typeof import('expo-iap');
  const ids: string[] = Object.values(PLUS);
  let ready: Promise<unknown> | null = null;
  const open = () => {
    ready ??= iap.initConnection().catch((error: unknown) => {
      ready = null;
      throw error;
    });
    return ready;
  };
  /** A purchase the store is never told about is refunded by Google after three days. */
  const settle = async (purchase: Purchase): Promise<BuyResult> => {
    if (purchase.purchaseState === 'pending') return 'pending';
    await iap.finishTransaction({ purchase, isConsumable: false });
    return 'bought';
  };
  const products = async () => {
    await open();
    return ((await iap.fetchProducts({ skus: ids, type: 'all' })) ?? []) as Array<Product | ProductSubscription>;
  };

  return {
    offers: async () => (await products()).map((p) => ({ productId: p.id, price: p.displayPrice })),

    buy: async (productId) => {
      const product = (await products()).find((p) => p.id === productId);
      if (!product) throw new Error('The store does not offer this right now.');
      return new Promise<BuyResult>((resolve, reject) => {
        const done = () => {
          updated.remove();
          failed.remove();
        };
        const updated = iap.purchaseUpdatedListener((purchase) => {
          if (purchase.productId !== productId) return;
          done();
          settle(purchase).then(resolve, reject);
        });
        const failed = iap.purchaseErrorListener((error) => {
          done();
          if (error.code === iap.ErrorCode.UserCancelled) resolve('cancelled');
          else reject(new Error('The store could not complete this. Check your purchases in the store before trying again.'));
        });
        const offers =
          product.type === 'subs' && product.platform === 'android'
            ? product.subscriptionOffers.flatMap((o) => (o.offerTokenAndroid ? [{ sku: productId, offerToken: o.offerTokenAndroid }] : [])).slice(0, 1)
            : [];
        const request =
          product.type === 'subs'
            ? iap.requestPurchase({
                type: 'subs',
                request: { apple: { sku: productId }, google: { skus: [productId], subscriptionOffers: offers } },
              })
            : iap.requestPurchase({ type: 'in-app', request: { apple: { sku: productId }, google: { skus: [productId] } } });
        request.catch((error: unknown) => {
          done();
          reject(error instanceof Error ? error : new Error('The store did not respond.'));
        });
      });
    },

    owned: async () => {
      await open();
      const list = await iap.getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
      for (const p of list) {
        // Finishes a purchase that was approved while the app was closed.
        if (ids.includes(p.productId) && p.purchaseState === 'purchased' && 'isAcknowledgedAndroid' in p && p.isAcknowledgedAndroid === false) {
          await settle(p).catch(() => undefined);
        }
      }
      return list.map((p) => ({
        productId: p.productId,
        pending: p.purchaseState !== 'purchased',
        expiresMs: ('expirationDateIOS' in p && p.expirationDateIOS) || null,
      }));
    },

    restore: async () => {
      await open();
      await iap.restorePurchases();
    },

    manage: () => iap.deepLinkToSubscriptions({ skuAndroid: PLUS.yearly }),
  };
}

export const store: StoreClient | null = BILLING_ON ? connect() : null;
