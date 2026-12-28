import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { BILLING, BillingMode } from '@/data/billing';
import { activeTier, allows, Feature, Membership, Tier } from '@/services/entitlement';
import { loadMembership, refreshMembership } from '@/services/membershipStore';
import { store } from '@/services/store';

interface MembershipState {
  /** Closed: paid tools locked, nothing for sale. Private: everything open, for our own testing. Test: enforced. */
  mode: BillingMode;
  tier: Tier;
  membership: Membership | null;
  /** False until the last known answer was read, so nothing locks for a moment at the start. */
  ready: boolean;
  can: (feature: Feature) => boolean;
  refresh: () => Promise<Membership | null>;
}

const Context = createContext<MembershipState | null>(null);

export const MembershipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Only a test build asks a store. A closed build never reads a stored answer, so there is none to forge.
  const enforced = BILLING === 'test';
  const [membership, setMembership] = useState<Membership | null>(null);
  const [ready, setReady] = useState(!enforced);
  const latest = useRef<Membership | null>(null);
  /** Moves on every minute, so a membership that ends while the app is open also ends in the app. */
  const [now, setNow] = useState(Date.now);

  const keep = useCallback((next: Membership | null) => {
    latest.current = next;
    setMembership(next);
    setNow(Date.now());
    return next;
  }, []);
  const refresh = useCallback(async () => keep(await refreshMembership(latest.current)), [keep]);

  useEffect(() => {
    if (!enforced) return;
    void loadMembership().then((known) => {
      keep(known);
      // Someone who just reinstalled has no known answer, so the store is asked before anything looks locked.
      if (known) setReady(true);
      void refresh().finally(() => setReady(true));
    });
    const stop = store?.onChange(() => void refresh());
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    const clock = setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      stop?.();
      back.remove();
      clearInterval(clock);
    };
  }, [enforced, keep, refresh]);

  const tier: Tier = BILLING === 'private' ? 'pro' : enforced ? activeTier(membership, now) : 'none';
  const value = useMemo<MembershipState>(
    () => ({ mode: BILLING, tier, membership, ready, refresh, can: (feature) => allows(tier, feature) }),
    [tier, membership, ready, refresh]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
};

export function useMembership(): MembershipState {
  const state = useContext(Context);
  if (!state) throw new Error('MembershipProvider is missing');
  return state;
}
