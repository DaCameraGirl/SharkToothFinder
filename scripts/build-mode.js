// The build tools' copy of the rule in src/data/billing.ts. A test keeps the two the same.
/** Closed unless a test mode is asked for by its exact name. */
const buildMode = (asked) => (['test', 'private'].includes(asked) ? asked : 'closed');
/** A closed build gets empty stand-ins for the paid tools and the store, so they are not in it at all. */
const STAND_INS = { '@/paid': '@/paid/closed', '@/services/store': '@/services/storeClosed' };
const moduleFor = (mode, name) => (mode === 'closed' && STAND_INS[name]) || name;
/** Only `dist` is ever published. */
const WEB_FOLDERS = { closed: 'dist', private: 'dist-private', test: 'dist-billing' };

module.exports = { buildMode, moduleFor, WEB_FOLDERS };
