/**
 * How this build treats memberships.
 * - closed: the paid tools are locked and are not in the build at all (see metro.config.js). Nothing is for sale.
 *   Every build is closed unless it asks for something else, so a missing or misspelled setting locks.
 * - test: memberships are enforced against a pretend store (web) or the store's sandbox (phones).
 * - private: everything is open. Only for testing on our own machines and phones, never published.
 * There is no value for real sales. Adding one needs Angela's approval first, see docs/BILLING_SETUP.md.
 */
export type BillingMode = 'closed' | 'test' | 'private';
export const billingMode = (asked: string | undefined): BillingMode => (asked === 'test' || asked === 'private' ? asked : 'closed');
export const BILLING = billingMode(process.env.EXPO_PUBLIC_BILLING);

/** Google's public key for this app, from the Play Console. Without it, no Google purchase is trusted. */
export const PLAY_LICENSE_KEY = process.env.EXPO_PUBLIC_PLAY_LICENSE_KEY ?? '';
export const APP_ID = 'com.dacameragirl.sharktoothfinder';
