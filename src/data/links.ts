const SITE = 'https://sharktoothfinder.compassultra.com';

/** Both stores need the privacy policy to be reachable inside the app. */
export const HELP_LINKS = {
  privacy: { title: 'Privacy policy', url: `${SITE}/privacy` },
  terms: { title: 'Terms of use', url: `${SITE}/terms` },
  support: { title: 'Support', url: `${SITE}/support` },
} as const;
