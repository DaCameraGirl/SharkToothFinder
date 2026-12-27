import type { Product, ProductSubscription, Purchase } from 'expo-iap';
import { APP_ID, BILLING, PLAY_LICENSE_KEY } from '@/data/billing';
import { OwnedPurchase, planFor, PLANS } from '@/services/entitlement';
import { isGenuinePlayPurchase } from '@/services/playSignature';
import { appleTrialDays, planChange, readGoogleOffers, replacementMode } from '@/services/storeRules';
import { BuyResult, Offer, StoreClient } from '@/services/storeTypes';

/** How long to wait for the store to report a plan change that starts later. */
const CHANGE_SETTLES_MS = 4000;

/** App Store and Google Play. Not even loaded unless this is a billing test build. */
function connect(): StoreClient {
  const iap = require('expo-iap') as typeof import('expo-iap');
  const ids = PLANS.map((p) => p.productId);
  let ready: Promise<unknown> | null = null;
  let buying = false;
  const open = () => {
    ready ??= iap.initConnection().catch((error: unknown) => {
      ready = null;
      throw error;
    });
    return ready;
  };

  /** Apple's records are checked by the system, Google's against the app's public key. */
  const isVerified = async (p: Purchase): Promise<boolean> => {
    if ('dataAndroid' in p || 'signatureAndroid' in p) {
      return isGenuinePlayPurchase({ data: p.dataAndroid, signature: p.signatureAndroid, productId: p.productId }, APP_ID, PLAY_LICENSE_KEY);
    }
    if ('appBundleIdIOS' in p && p.appBundleIdIOS && p.appBundleIdIOS !== APP_ID) return false;
    return (await iap.isTransactionVerifiedIOS(p.productId).catch(() => false)) === true;
  };

  /** A purchase the store is never told about is refunded by Google after three days. */
  const settle = async (purchase: Purchase): Promise<BuyResult> => {
    if (purchase.purchaseState === 'pending') return 'pending';
    if (!(await isVerified(purchase))) throw new Error('This purchase could not be verified. Tap Restore purchases to try again.');
    await iap.finishTransaction({ purchase, isConsumable: false });
    return 'bought';
  };
  const products = async () => {
    await open();
    const all = ((await iap.fetchProducts({ skus: ids, type: 'subs' })) ?? []) as Array<Product | ProductSubscription>;
    return all.filter((p): p is ProductSubscription => p.type === 'subs');
  };
  const list = async () => {
    await open();
    return (await iap.getAvailablePurchases({ onlyIncludeActiveItemsIOS: true })).filter((p) => ids.includes(p.productId));
  };

  return {
    offers: async () => {
      const found = await products();
      const group = found.flatMap((p) => (p.platform === 'ios' && p.subscriptionGroupIdIOS ? [p.subscriptionGroupIdIOS] : []))[0];
      const eligible = group ? await iap.isEligibleForIntroOfferIOS(group).catch(() => false) : false;
      return found.flatMap((p): Offer[] => {
        if (p.platform === 'android') {
          const { offer } = readGoogleOffers(p.id, p.subscriptionOffers);
          return offer ? [offer] : [];
        }
        const intro = {
          mode: p.introductoryPricePaymentModeIOS,
          unit: p.introductoryPriceSubscriptionPeriodIOS,
          count: p.introductoryPriceNumberOfPeriodsIOS,
        };
        return [{ productId: p.id, price: p.displayPrice, trialDays: appleTrialDays(intro, eligible) }];
      });
    },

    buy: async (productId, current) => {
      if (buying) throw new Error('Another purchase is still open.');
      const change = planChange(current, productId);
      if (change === 'same') throw new Error('You already have this plan.');
      buying = true;
      try {
        const product = (await products()).find((p) => p.id === productId);
        if (!product) throw new Error('The store does not offer this right now.');
        const google = product.platform === 'android' ? readGoogleOffers(productId, product.subscriptionOffers) : null;
        // Without the old purchase, Google would start a second subscription beside the first.
        const old = google && change !== 'new' ? (await list()).find((p) => p.productId === current) : null;
        if (google && change !== 'new' && !old?.purchaseToken) throw new Error('Your current plan could not be read from the store. Try again with a signal.');
        const offerToken = google && ((change === 'new' ? google.trialToken : null) ?? google.regularToken);

        return await new Promise<BuyResult>((resolve, reject) => {
          const done = () => {
            updated.remove();
            failed.remove();
          };
          const updated = iap.purchaseUpdatedListener((purchase) => {
            // A change that starts later is reported with the old product.
            const ours = purchase.productId === productId || (change !== 'new' && Boolean(planFor(purchase.productId)));
            if (!ours) return;
            done();
            settle(purchase).then(resolve, reject);
          });
          const failed = iap.purchaseErrorListener((error) => {
            done();
            if (error.code === iap.ErrorCode.UserCancelled) resolve('cancelled');
            else reject(new Error('The store could not complete this. Check your purchases in the store before trying again.'));
          });
          iap
            .requestPurchase({
              type: 'subs',
              request: {
                apple: { sku: productId },
                google: {
                  skus: [productId],
                  subscriptionOffers: offerToken ? [{ sku: productId, offerToken }] : [],
                  ...(old?.purchaseToken
                    ? {
                        purchaseToken: old.purchaseToken,
                        subscriptionProductReplacementParams: { oldProductId: old.productId, replacementMode: replacementMode(change) },
                      }
                    : {}),
                },
              },
            })
            .then(() => {
              // Some later-starting changes are accepted without any report. The list of purchases then tells what is true.
              if (change !== 'new') setTimeout(() => { done(); resolve('bought'); }, CHANGE_SETTLES_MS);
            })
            .catch((error: unknown) => {
              done();
              reject(error instanceof Error ? error : new Error('The store did not respond.'));
            });
        });
      } finally {
        buying = false;
      }
    },

    owned: async () => {
      const result: OwnedPurchase[] = [];
      for (const p of await list()) {
        const verified = await isVerified(p);
        // Finishes a purchase that was approved while the app was closed.
        if (verified && p.purchaseState === 'purchased' && 'isAcknowledgedAndroid' in p && p.isAcknowledgedAndroid === false) {
          await settle(p).catch(() => undefined);
        }
        const revoked =
          ('revocationDateIOS' in p && Boolean(p.revocationDateIOS)) ||
          ('isUpgradedIOS' in p && p.isUpgradedIOS === true) ||
          ('isSuspendedAndroid' in p && p.isSuspendedAndroid === true);
        result.push({
          productId: p.productId,
          transactionId: p.transactionId ?? p.purchaseToken ?? p.id,
          pending: p.purchaseState !== 'purchased',
          verified,
          revoked,
          expiresMs: ('expirationDateIOS' in p && p.expirationDateIOS) || null,
          renews: typeof p.isAutoRenewing === 'boolean' ? p.isAutoRenewing : null,
        });
      }
      return result;
    },

    restore: async () => {
      await open();
      await iap.restorePurchases();
    },

    manage: (current) => iap.deepLinkToSubscriptions({ skuAndroid: current ?? ids[0]!, packageNameAndroid: APP_ID }),

    onChange: (changed) => {
      const listener = iap.purchaseUpdatedListener((purchase) => {
        // While a purchase is open, buy() settles it.
        if (buying || !planFor(purchase.productId)) return;
        settle(purchase).then(changed, () => undefined);
      });
      return () => listener.remove();
    },
  };
}

export const store: StoreClient | null = BILLING === 'test' ? connect() : null;
