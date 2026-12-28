import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PlansButton } from '@/components/Locked';
import { Button } from '@/components/ui';
import { NOT_ON_SALE, PRIVATE_TEST, TIER_TEXT } from '@/data/plans';
import { CREATOR } from '@/services/exportData';
import { useMembership } from '@/services/membership';
import { COASTAL_THEME } from '@/theme/coastal';

const POINTS = [
  ['It looks at the surface', 'A phone camera cannot see through sand. The scanner marks things that look like teeth and are at least partly visible.'],
  ['You make the final call', 'It misses teeth, and it sometimes marks shells and stones. Tap a box to look closer, then check the real thing.'],
  ['Your finds stay with you', 'Photos and finds are stored only on this device. Location is off until you turn it on. Make a backup now and then.'],
  ['Watch the water', 'Look up often. Know the tide, and check that collecting is allowed on your beach.'],
] as const;

export const Intro: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { mode, tier } = useMembership();
  return (
  <Modal visible animationType="fade" onRequestClose={onDone}>
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        Before your first scan
      </Text>
      {POINTS.map(([title, body]) => (
        <View key={title} style={styles.point}>
          <Text style={styles.heading}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
        </View>
      ))}
      <View style={styles.point}>
        <Text style={styles.heading}>Plus and Pro</Text>
        <Text style={styles.body}>
          {mode === 'private'
            ? PRIVATE_TEST
            : mode === 'closed'
              ? NOT_ON_SALE
            : `Scanning needs a membership. Plus: ${TIER_TEXT.plus.line} Pro: ${TIER_TEXT.pro.line} You can read the plans, terms, privacy policy and guide before you buy anything.`}
        </Text>
        {tier === 'none' ? <PlansButton label="Compare Plus and Pro" /> : null}
      </View>
      <Text style={styles.credit}>{CREATOR}</Text>
      <Button label="Got it" kind="primary" onPress={onDone} />
    </ScrollView>
  </Modal>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COASTAL_THEME.colors.abyss },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingVertical: 56, gap: 22, maxWidth: 560, alignSelf: 'center' },
  title: { color: COASTAL_THEME.colors.textPrimary, fontSize: 28, fontWeight: '800' },
  point: { gap: 4 },
  credit: { color: COASTAL_THEME.colors.textSecondary, fontSize: 14, lineHeight: 20 },
  heading: { color: COASTAL_THEME.colors.sand, fontSize: 18, fontWeight: '700' },
  body: { color: COASTAL_THEME.colors.textPrimary, fontSize: 16, lineHeight: 23 },
});
