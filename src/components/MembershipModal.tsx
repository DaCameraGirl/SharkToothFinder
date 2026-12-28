import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Page, pageText } from '@/components/Page';
import { Button, Chip } from '@/components/ui';
import { CREATOR } from '@/services/exportData';
import { COMPARISON, NOT_ON_SALE, PLANNED_PRICES, PRIVATE_TEST, STORE_RULES, TIER_TEXT } from '@/data/plans';
import { HELP_LINKS } from '@/data/links';
import { Membership, Period, Plan, planFor, PLANS } from '@/services/entitlement';
import { useMembership } from '@/services/membership';
import { store } from '@/services/store';
import { planChange, StoreError } from '@/services/storeRules';
import { Offer } from '@/services/storeTypes';
import { COASTAL_THEME } from '@/theme/coastal';

const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
const PER: Record<Period, string> = { monthly: 'month', yearly: 'year' };

function currentText(m: Membership, tier: 'plus' | 'pro'): string {
  const plan = planFor(m.productId);
  const until = m.expiresMs === null ? '' : m.renews === false ? ` It ends on ${date(m.expiresMs)} and does not renew.` : ` The current period runs until ${date(m.expiresMs)}.`;
  return `You have ${TIER_TEXT[tier].name}${plan ? `, paid by the ${PER[plan.period]}` : ''}.${until}`;
}

/** What the store will do, said before anything is bought. */
function terms(plan: Plan, offer: Offer, change: ReturnType<typeof planChange>): string {
  const price = `${offer.price} per ${PER[plan.period]}`;
  if (change === 'downgrade') return `Your current plan runs to the end of the time you paid for. Then ${TIER_TEXT[plan.tier].name} starts at ${price} and renews until you cancel.`;
  const trial = change === 'new' && offer.trialDays ? `${offer.trialDays} days free, then ${price}. ${STORE_RULES.trial} ` : `${price}. `;
  return `${trial}Renews every ${PER[plan.period]} until you cancel in your store account. ${STORE_RULES.renewal}`;
}

/** Compares Plus and Pro, sells them in a test build, and says so in builds that sell nothing. */
export const MembershipModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { mode, tier, membership, refresh } = useMembership();
  /** Only a build with a store can sell, restore or manage anything. */
  const selling = mode === 'test';
  const [period, setPeriod] = useState<Period>('yearly');
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const current = tier === 'none' ? null : (membership?.productId ?? null);

  const loadOffers = () => store?.offers().then(setOffers, () => setMessage('The store cannot be reached. Try again when you have a signal.'));
  useEffect(() => void loadOffers(), []);

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage('');
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(error instanceof StoreError ? error.message : 'The store did not respond. Check your signal, and look at your purchases in the store before you try again.');
    } finally {
      setBusy(false);
    }
  };
  const buy = (plan: Plan) =>
    run(async () => {
      const result = await store!.buy(plan.productId, current);
      if (result === 'cancelled') return 'Nothing was bought.';
      if (result === 'pending') return 'Waiting for the store to approve this. Your membership starts by itself once it does.';
      const next = await refresh();
      void loadOffers(); // a used trial is not offered again
      if (next?.productId === plan.productId) return `Thank you. ${TIER_TEXT[plan.tier].name} is on.`;
      if (next) return `Your change is planned. ${TIER_TEXT[next.tier].name} stays on until the end of the time you paid for.`;
      return 'Bought, but the store has not confirmed it yet. Tap Restore purchases in a minute.';
    });
  const restore = () =>
    run(async () => {
      await store!.restore();
      const next = await refresh();
      return next ? `${TIER_TEXT[next.tier].name} is on.` : 'No active membership was found for this store account.';
    });

  return (
    <Page title="Plans" onClose={onClose}>
      <Text style={pageText.body}>
        {mode === 'private'
          ? PRIVATE_TEST
          : mode === 'closed'
            ? NOT_ON_SALE
          : tier !== 'none' && membership
            ? currentText(membership, tier)
            : 'Finds you save stay yours. If a membership ends, you can still open, edit, export and back up everything you saved.'}
      </Text>

      {selling ? (
        <View style={pageText.row}>
          <Chip label="Yearly" selected={period === 'yearly'} onPress={() => setPeriod('yearly')} />
          <Chip label="Monthly" selected={period === 'monthly'} onPress={() => setPeriod('monthly')} />
        </View>
      ) : null}

      {(['plus', 'pro'] as const).map((t) => {
        const plan = PLANS.find((p) => p.tier === t && p.period === period)!;
        const offer = offers?.find((o) => o.productId === plan.productId);
        const change = planChange(current, plan.productId);
        return (
          <View key={t} style={[styles.plan, t === 'pro' && styles.pro]}>
            <Text style={styles.name} accessibilityRole="header">
              {TIER_TEXT[t].name}
            </Text>
            <Text style={pageText.body}>{TIER_TEXT[t].line}</Text>
            {mode === 'closed' ? (
              <Text style={pageText.small}>Planned price in the United States: {PLANNED_PRICES[t]}. New subscribers can try a yearly plan free for seven days.</Text>
            ) : null}
            {selling && change === 'same' ? <Text style={styles.yours}>This is your plan.</Text> : null}
            {selling && offer && change !== 'same' ? (
              <View style={styles.buy}>
                <Text style={styles.price}>
                  {offer.price} per {PER[period]}
                </Text>
                <Button
                  label={
                    change === 'new' && offer.trialDays
                      ? `Try ${TIER_TEXT[t].name} free for ${offer.trialDays} days`
                      : `${change === 'new' ? 'Get' : 'Change to'} ${TIER_TEXT[t].name}, ${period}`
                  }
                  kind="primary"
                  disabled={busy}
                  onPress={() => void buy(plan)}
                />
                <Text style={pageText.small}>{terms(plan, offer, change)}</Text>
              </View>
            ) : null}
          </View>
        );
      })}

      {message ? (
        <Text style={styles.message} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
      <View>
        <View style={styles.tableRow}>
          <Text style={[pageText.heading, styles.feature]} accessibilityRole="header">
            What you get
          </Text>
          <Text style={styles.tick}>Plus</Text>
          <Text style={styles.tick}>Pro</Text>
        </View>
        {COMPARISON.map((c) => (
          <View key={c.label} style={styles.tableRow} accessible accessibilityLabel={`${c.label}, in ${c.plus ? 'Plus and Pro' : 'Pro only'}. ${c.detail}`}>
            <View style={styles.feature}>
              <Text style={pageText.strong}>{c.label}</Text>
              <Text style={pageText.small}>{c.detail}</Text>
            </View>
            <Text style={styles.tick}>{c.plus ? '✓' : ''}</Text>
            <Text style={styles.tick}>✓</Text>
          </View>
        ))}
        <Text style={[pageText.small, styles.always]}>
          Always open, also without a membership: your saved finds, table and data export, backup, the plain map, the guide and help.
        </Text>
      </View>

      {selling ? (
        <View style={styles.actions}>
          <Text style={pageText.small}>
            Payment goes through your App Store or Google Play account. Cancel or change plans there at any time. Free trials are for new
            subscribers on yearly plans, and the store decides who can have one. {STORE_RULES.price}
          </Text>
          <Button label="Restore purchases" disabled={busy} onPress={() => void restore()} />
          {current ? (
            <Button label="Manage or cancel" onPress={() => void store!.manage(current).catch(() => setMessage('Open your store account to manage this.'))} />
          ) : null}
        </View>
      ) : null}
      <View style={pageText.row}>
        {Object.values(HELP_LINKS).map((l) => (
          <Button key={l.url} label={l.title} onPress={() => void Linking.openURL(l.url).catch(() => undefined)} />
        ))}
      </View>
      <Text style={pageText.small}>{CREATOR}</Text>
    </Page>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  plan: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border },
  pro: { borderColor: C.sand },
  name: { color: C.textPrimary, fontSize: 24, fontWeight: '900' },
  yours: { color: C.seafoam, fontSize: 16, fontWeight: '700' },
  buy: { gap: 8, marginTop: 4 },
  price: { color: C.textPrimary, fontSize: 20, fontWeight: '800' },
  message: { color: C.sand, fontSize: 16, lineHeight: 23, fontWeight: '600' },
  actions: { gap: 10 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border },
  feature: { flex: 1 },
  tick: { width: 44, color: C.seafoam, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  always: { marginTop: 12 },
});
