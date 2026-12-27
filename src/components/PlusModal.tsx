import React, { useEffect, useState } from 'react';
import { Linking, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { FREE_FINDS, PLUS, StoredPlus } from '@/services/entitlement';
import { plusIsActive } from '@/services/plusStore';
import { store } from '@/services/store';
import { Offer } from '@/services/storeTypes';
import { COASTAL_THEME } from '@/theme/coastal';

const SITE = 'https://sharktoothfinder.compassultra.com';

/** The optional upgrade. Never opened while billing is off. */
export const PlusModal: React.FC<{
  plus: StoredPlus | null;
  onRefresh: () => Promise<StoredPlus | null>;
  onClose: () => void;
}> = ({ plus, onRefresh, onClose }) => {
  const [offers, setOffers] = useState<Offer[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const active = plusIsActive(plus);

  useEffect(() => {
    store?.offers().then(setOffers, () => setMessage('The store cannot be reached. Try again when you have a signal.'));
  }, []);

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage('');
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The store did not respond.');
    } finally {
      setBusy(false);
    }
  };
  const buy = (productId: string) =>
    run(async () => {
      const result = await store!.buy(productId);
      if (result === 'cancelled') return 'Nothing was bought.';
      if (result === 'pending') return 'Waiting for the store to approve this. Plus starts by itself once it does.';
      return (await onRefresh()) ? 'Thank you. Plus is on.' : 'Bought, but the store has not confirmed it yet. Tap Restore purchases in a minute.';
    });
  const restore = () =>
    run(async () => {
      await store!.restore();
      return (await onRefresh()) ? 'Plus is on.' : 'No purchase was found for this store account.';
    });
  const price = (id: string) => offers?.find((o) => o.productId === id)?.price;
  const yearly = price(PLUS.yearly);
  const lifetime = price(PLUS.lifetime);

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <View style={styles.bar}>
          <Text style={styles.title} accessibilityRole="header">
            Plus
          </Text>
          <Button label="Close" onPress={onClose} />
        </View>
        <Text style={styles.body}>
          {active
            ? plus?.kind === 'lifetime'
              ? 'You have Plus for good. Save as many finds as you like.'
              : 'You have Plus. Save as many finds as you like.'
            : `Save as many finds as you like. Without Plus you can keep ${FREE_FINDS}.`}
        </Text>
        <Text style={styles.body}>
          Scanning, measuring, the map and backups are free either way. Finds you already saved always stay yours to open
          and export.
        </Text>
        {!active && yearly ? (
          <View style={styles.option}>
            <Button label={`${yearly} per year`} kind="primary" disabled={busy} onPress={() => void buy(PLUS.yearly)} />
            <Text style={styles.small}>Renews every year at this price until you cancel in the store.</Text>
          </View>
        ) : null}
        {!active && lifetime ? (
          <View style={styles.option}>
            <Button label={`${lifetime} once`} disabled={busy} onPress={() => void buy(PLUS.lifetime)} />
            <Text style={styles.small}>One payment. No renewal.</Text>
          </View>
        ) : null}
        {message ? (
          <Text style={styles.message} accessibilityLiveRegion="polite">
            {message}
          </Text>
        ) : null}
        <Button label="Restore purchases" disabled={busy} onPress={() => void restore()} />
        {active && plus?.kind === 'yearly' ? (
          <Button label="Manage or cancel" onPress={() => void store!.manage().catch(() => setMessage('Open your store account to manage this.'))} />
        ) : null}
        <View style={styles.links}>
          <Button label="Terms" onPress={() => void Linking.openURL(`${SITE}/terms`).catch(() => undefined)} />
          <Button label="Privacy" onPress={() => void Linking.openURL(`${SITE}/privacy`).catch(() => undefined)} />
        </View>
      </ScrollView>
    </Modal>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.abyss },
  content: { padding: 20, paddingTop: 56, gap: 18, paddingBottom: 48, maxWidth: 560, width: '100%', alignSelf: 'center' },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: C.textPrimary, fontSize: 26, fontWeight: '800' },
  body: { color: C.textPrimary, fontSize: 16, lineHeight: 23 },
  option: { gap: 6 },
  small: { color: C.textSecondary, fontSize: 14, lineHeight: 20 },
  message: { color: C.sand, fontSize: 15, lineHeight: 21 },
  links: { flexDirection: 'row', gap: 10 },
});
