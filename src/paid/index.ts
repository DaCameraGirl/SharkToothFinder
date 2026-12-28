import * as tools from '@/paid/tools';

/** The paid tools, or null in a closed build, where metro.config.js puts `closed.ts` in place of this file. */
export const paid: typeof tools | null = tools;
