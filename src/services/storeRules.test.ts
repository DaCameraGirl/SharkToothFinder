import { createSign, generateKeyPairSync, createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { appleTrialDays, periodDays, planChange, readGoogleOffers, renews, replacementMode } from '@/services/storeRules';
import { isGenuinePlayPurchase, isSignedBy, sha1 } from '@/services/playSignature';

const id = (plan: string) => `com.dacameragirl.sharktoothfinder.${plan}`;
const phase = (formattedPrice: string, micros: number, billingPeriod: string) => ({ formattedPrice, priceAmountMicros: String(micros), billingPeriod });

describe('renewal', () => {
  it('is unknown when the store did not tell, never "does not renew"', () => {
    const silent = { isAutoRenewing: false };
    expect(renews(silent as object)).toBeNull();
    expect(renews({ renewalInfoIOS: null, autoRenewingAndroid: null })).toBeNull();
    expect(renews({ renewalInfoIOS: { willAutoRenew: false } })).toBe(false);
    expect(renews({ autoRenewingAndroid: true })).toBe(true);
  });
});

describe('changing plans', () => {
  it('knows an upgrade from a downgrade', () => {
    expect(planChange(null, id('plus.monthly'))).toBe('new');
    expect(planChange(id('plus.yearly'), id('pro.monthly'))).toBe('upgrade');
    expect(planChange(id('pro.monthly'), id('plus.yearly'))).toBe('downgrade');
    expect(planChange(id('pro.monthly'), id('pro.yearly'))).toBe('period');
    expect(planChange(id('pro.monthly'), id('pro.monthly'))).toBe('same');
  });

  it('lets paid Pro time run out before Plus starts', () => {
    expect(replacementMode('downgrade')).toBe('deferred');
    expect(replacementMode('upgrade')).toBe('charge-prorated-price');
  });
});

describe('offers', () => {
  const regular = { offerTokenAndroid: 'base', pricingPhasesAndroid: { pricingPhaseList: [phase('$39.99', 39990000, 'P1Y')] } };
  const trial = { offerTokenAndroid: 'trial', pricingPhasesAndroid: { pricingPhaseList: [phase('Free', 0, 'P1W'), phase('$39.99', 39990000, 'P1Y')] } };

  it('shows the regular price beside a trial, never "Free"', () => {
    expect(readGoogleOffers('x', [trial, regular])).toEqual({
      offer: { productId: 'x', price: '$39.99', trialDays: 7 }, regularToken: 'base', trialToken: 'trial',
    });
    expect(readGoogleOffers('x', [trial]).offer?.price).toBe('$39.99');
  });

  it('shows no trial to someone Google does not offer one', () => {
    expect(readGoogleOffers('x', [regular])).toMatchObject({ offer: { trialDays: null }, trialToken: null });
    expect(readGoogleOffers('x', []).offer).toBeNull();
  });

  it('reads trial lengths', () => {
    expect(['P7D', 'P1W', 'P1M', 'PT5M', null].map(periodDays)).toEqual([7, 7, 30, null, null]);
    expect(appleTrialDays({ mode: 'free-trial', unit: 'week', count: '1' }, true)).toBe(7);
    expect(appleTrialDays({ mode: 'free-trial', unit: 'day', count: 7 }, true)).toBe(7);
    expect(appleTrialDays({ mode: 'free-trial', unit: 'week', count: '1' }, false)).toBeNull();
    expect(appleTrialDays({ mode: 'pay-up-front', unit: 'week', count: '1' }, true)).toBeNull();
  });
});

describe('Google Play signatures', () => {
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const publicKey = keys.publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
  const sign = (data: string) => createSign('RSA-SHA1').update(data).sign(keys.privateKey, 'base64');
  const app = 'com.dacameragirl.sharktoothfinder';
  const record = (more = {}) => JSON.stringify({ packageName: app, productId: id('pro.yearly'), purchaseToken: 'ü1', ...more });

  it('computes SHA-1 like everyone else, at every padding length', () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 300]) {
      const text = Buffer.alloc(n, 'a');
      expect(Buffer.from(sha1(text)).toString('hex')).toBe(createHash('sha1').update(text).digest('hex'));
    }
  });

  it('accepts a real signature and refuses changed text, another key and rubbish', () => {
    const data = record();
    expect(isSignedBy(data, sign(data), publicKey)).toBe(true);
    expect(isSignedBy(data.replace('yearly', 'yearlz'), sign(data), publicKey)).toBe(false);
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
    expect(isSignedBy(data, sign(data), other)).toBe(false);
    for (const bad of ['', 'AAAA', '***']) expect(isSignedBy(data, bad, publicKey)).toBe(false);
  });

  it('refuses a genuine record for another app or product, and everything when no key is set', () => {
    const check = (data: string, key = publicKey) => isGenuinePlayPurchase({ data, signature: sign(data), productId: id('pro.yearly') }, app, key);
    expect(check(record())).toBe(true);
    expect(check(record({ packageName: 'someone.else' }))).toBe(false);
    expect(check(record({ productId: id('plus.monthly') }))).toBe(false);
    expect(check(record(), '')).toBe(false);
  });
});
