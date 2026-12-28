import { Feature } from '@/services/entitlement';

/** What each membership gives, in the words used on the plans screen. Only finished features belong here. */

export const TIER_TEXT = {
  plus: { name: 'Plus', line: 'Find teeth, measure them and keep every one.' },
  pro: { name: 'Pro', line: 'Everything in Plus, with tools for studying and documenting a collection.' },
} as const;

/** Set by Angela on December 27, 2026, in US dollars. Shown only while nothing can be bought. After that the store's own price is shown. */
export const PLANNED_PRICES = {
  plus: '$4.99 a month or $39.99 a year',
  pro: '$9.99 a month or $79.99 a year',
} as const;
/**
 * How the stores handle trials, renewals and prices, checked against their own pages on December 28, 2026 (docs/BILLING_SETUP.md).
 * The website's terms repeat these sentences, and ml/test_site.py compares them.
 */
export const STORE_RULES = {
  trial: 'To pay nothing, cancel at least a day before the trial ends. If you cancel a trial, the membership may stop right away.',
  renewal: 'To stop a renewal, cancel at least two days before the renewal date, because the store may charge you that early.',
  price: 'The store tells you before a price goes up, and asks you to agree where that is required.',
} as const;
export const NOT_ON_SALE = 'Plus and Pro are not on sale yet, so scanning and the other paid tools are locked. Finds you saved earlier stay yours. You can open, edit, export and back up all of them.';
export const PRIVATE_TEST = 'This is a private test version. Everything is open, and nothing is for sale. Do not share it.';

export const COMPARISON: ReadonlyArray<{ label: string; detail: string; plus: boolean }> = [
  { label: 'Live and photo scanning', detail: 'Marks likely teeth on the surface. Works without a signal, with sound and vibration.', plus: true },
  { label: 'Closer look and coin measuring', detail: 'Zoom in on a find, and get its length from a coin in the photo.', plus: true },
  { label: 'Unlimited finds', detail: 'Photos, places, notes and tags, with search and sorting.', plus: true },
  { label: 'Side by side comparison', detail: 'Two finds at the same zoom, and a search for repeated photos.', plus: true },
  { label: 'Map, backup and table export', detail: 'A private offline map, and files you keep.', plus: true },
  { label: 'Identification help', detail: 'Guided questions compared with a sourced library. It shows its reasons, and says so when it cannot tell.', plus: false },
  { label: 'Fossil reference library', detail: 'Tooth types with diagrams, sizes, periods, places, look-alikes and sources. Kept on your phone.', plus: false },
  { label: 'Specimen analysis', detail: 'Height, widths, crown, root and tip angle from points you can move, each with its likely error.', plus: false },
  { label: 'Collector records', detail: 'Collection numbers, categories, condition, geology, more photos and identification history.', plus: false },
  { label: 'Discovery maps', detail: 'Groups, filters and colors by type or category, and places that stay out of everything you share.', plus: false },
  { label: 'Insights and trips', detail: 'Your finds over time, by size, type and trip, counted from your own collection.', plus: false },
  { label: 'PDF reports', detail: 'A printable catalog with photos, sizes, notes and what is uncertain.', plus: false },
];

/** Said where a locked feature would have opened. */
export const FEATURE_TEXT: Record<Feature, { title: string; body: string }> = {
  scan: { title: 'Scanning needs a membership', body: 'Live scanning and photo scanning are part of Plus and Pro. Finds you saved earlier stay open, and you can export them any time.' },
  saveNew: { title: 'Saving new finds needs a membership', body: 'New finds are part of Plus and Pro. Everything you saved earlier stays yours.' },
  measure: { title: 'Measuring needs a membership', body: 'Measuring with a coin is part of Plus and Pro. You can still type in a length.' },
  compare: { title: 'Comparing needs a membership', body: 'Side by side comparison is part of Plus and Pro.' },
  identify: { title: 'Identification help is part of Pro', body: 'Answer questions about a tooth and compare it with a sourced library.' },
  library: { title: 'The reference library is part of Pro', body: 'Diagrams, sizes, periods, places and look-alikes for each type of tooth, with sources.' },
  analyze: { title: 'Specimen analysis is part of Pro', body: 'Measure height, widths, crown, root and angles from points you can move.' },
  records: { title: 'Collector records are part of Pro', body: 'Collection numbers, categories, condition, geology, more photos and history.' },
  maps: { title: 'Discovery maps are part of Pro', body: 'Group finds by spot, filter them, and color them by type or category.' },
  insights: { title: 'Insights are part of Pro', body: 'See your finds over time, by size, by type and by trip.' },
  reports: { title: 'PDF reports are part of Pro', body: 'Make a printable catalog of your collection. Table and data files are open to everyone.' },
};
