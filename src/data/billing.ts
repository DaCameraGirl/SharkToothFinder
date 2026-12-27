/**
 * Purchases are off. They are shown only in a test build made with EXPO_PUBLIC_BILLING=test.
 * Turning them on for everyone needs Angela's approval first, see docs/BILLING_SETUP.md.
 */
export const BILLING_ON = process.env.EXPO_PUBLIC_BILLING === 'test';
