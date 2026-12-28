import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui';
import { COASTAL_THEME } from '@/theme/coastal';

/** A full screen that slides over the app, with a title and a way out. `top` stays in place while the rest scrolls.
 * A new `scrollKey` starts at the top again. Do not give a Page itself a key: an iPhone can lose a window that is replaced by another. */
export const Page: React.FC<{ title: string; onClose: () => void; closeLabel?: string; top?: React.ReactNode; scrollKey?: string; children: React.ReactNode }> = ({
  title,
  onClose,
  closeLabel = 'Close',
  top,
  scrollKey,
  children,
}) => (
  <Modal visible animationType="slide" onRequestClose={onClose}>
    <SafeAreaView style={styles.root}>
      <View style={styles.bar}>
        <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        <Button label={closeLabel} onPress={onClose} />
      </View>
      {top}
      <ScrollView key={scrollKey} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  </Modal>
);

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.abyss },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border },
  title: { flex: 1, color: C.textPrimary, fontSize: 21, fontWeight: '800' },
  content: { ...COASTAL_THEME.column, padding: 16, gap: 18, paddingBottom: 40 },
});

/** Text styles shared by the pages. */
export const pageText = StyleSheet.create({
  heading: { color: C.seafoam, fontSize: 18, fontWeight: '700' },
  strong: { color: C.textPrimary, fontSize: 16, fontWeight: '700' },
  body: { color: C.sand, fontSize: 15, lineHeight: 22 },
  small: { color: C.textSecondary, fontSize: 14, lineHeight: 20 },
  problem: { color: C.coral, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  panel: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
