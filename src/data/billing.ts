/**
 * How this build treats memberships.
 * - preview: nothing is for sale and everything is open. Every normal build is a preview.
 * - test: memberships are enforced against a pretend store (web) or the store's sandbox (phones).
 * There is no value for real sales. Adding one needs Angela's approval first, see docs/BILLING_SETUP.md.
 */
export const BILLING: 'preview' | 'test' = process.env.EXPO_PUBLIC_BILLING === 'test' ? 'test' : 'preview';

/** Google's public key for this app, from the Play Console. Without it, no Google purchase is trusted. */
export const PLAY_LICENSE_KEY = process.env.EXPO_PUBLIC_PLAY_LICENSE_KEY ?? '';
export const APP_ID = 'com.dacameragirl.sharktoothfinder';
