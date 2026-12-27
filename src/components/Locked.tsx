import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MembershipModal } from '@/components/MembershipModal';
import { Button } from '@/components/ui';
import { FEATURE_TEXT } from '@/data/plans';
import { Feature } from '@/services/entitlement';
import { COASTAL_THEME } from '@/theme/coastal';

/** Opens the plans from wherever it is. iOS cannot show a window of the main screen over another open window. */
export const PlansButton: React.FC<{ label?: string; kind?: 'primary' | 'plain' }> = ({ label = 'See plans', kind }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button label={label} kind={kind} onPress={() => setOpen(true)} />
      {open ? <MembershipModal onClose={() => setOpen(false)} /> : null}
    </>
  );
};

/** Stands where a feature would be when the membership does not cover it. */
export const Locked: React.FC<{ feature: Feature }> = ({ feature }) => {
  const { title, body } = FEATURE_TEXT[feature];
  return (
    <View style={styles.panel}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
      <PlansButton kind="primary" />
    </View>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  panel: { gap: 12, padding: 18, borderRadius: 14, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border },
  title: { color: C.textPrimary, fontSize: 18, fontWeight: '800' },
  body: { color: C.sand, fontSize: 15, lineHeight: 22 },
});
