// The build tools' copy of the rule in src/data/billing.ts. A test keeps the two the same.
/** Closed unless a test mode is asked for by its exact name. */
const buildMode = (asked) => (['test', 'private'].includes(asked) ? asked : 'closed');
/** A closed build gets an empty stand-in for the paid tools, so they are not in it at all. */
const moduleFor = (mode, name) => (mode === 'closed' && name === '@/paid' ? '@/paid/closed' : name);
/** Only `dist` is ever published. */
const WEB_FOLDERS = { closed: 'dist', private: 'dist-private', test: 'dist-billing' };

module.exports = { buildMode, moduleFor, WEB_FOLDERS };
