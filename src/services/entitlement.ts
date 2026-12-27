/** Rules for the optional Plus upgrade. No store code here, so every rule can be tested. */

/** Proposed ids. Nothing exists in either store yet, see docs/BILLING_SETUP.md. */
export const PLUS = {
  yearly: 'com.dacameragirl.sharktoothfinder.plus.yearly',
  lifetime: 'com.dacameragirl.sharktoothfinder.plus.lifetime',
} as const;
export type PlusKind = keyof typeof PLUS;

/** Proposed number of finds without Plus. */
export const FREE_FINDS = 25;
const OFFLINE_GRACE_MS = 7 * 86_400_000;

export interface OwnedPurchase {
  productId: string;
  /** Waiting for approval or payment. */
  pending: boolean;
  /** Null when the store gives no end date. Google lists only subscriptions that are still active. */
  expiresMs: number | null;
}

export interface StoredPlus {
  kind: PlusKind;
  expiresMs: number | null;
  checkedMs: number;
}

/** Asks the store. If it cannot be reached, the last known answer stays. */
export async function checkPlus(
  owned: () => Promise<OwnedPurchase[]>,
  known: StoredPlus | null,
  nowMs: number
): Promise<StoredPlus | null> {
  let purchases: OwnedPurchase[];
  try {
    purchases = await owned();
  } catch {
    return known;
  }
  const valid = purchases.filter((p) => !p.pending && (p.expiresMs === null || p.expiresMs > nowMs));
  if (valid.some((p) => p.productId === PLUS.lifetime)) return { kind: 'lifetime', expiresMs: null, checkedMs: nowMs };
  const yearly = valid.find((p) => p.productId === PLUS.yearly);
  return yearly ? { kind: 'yearly', expiresMs: yearly.expiresMs, checkedMs: nowMs } : null;
}

export function hasPlus(plus: StoredPlus | null, nowMs: number): boolean {
  return plus !== null && (plus.expiresMs === null || nowMs < plus.expiresMs + OFFLINE_GRACE_MS);
}

/** Only new saves are ever limited. Opening, editing, exporting and restoring never are. */
export function maySaveNew(s: { billingOn: boolean; plus: boolean; finds: number }): boolean {
  return !s.billingOn || s.plus || s.finds < FREE_FINDS;
}
