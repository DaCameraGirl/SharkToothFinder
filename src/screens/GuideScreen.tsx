import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Locked } from '@/components/Locked';
import { Button } from '@/components/ui';
import { COLLECTING_NOTES, GUIDE_SOURCES, GuideNote, SCANNING_TIPS, TOOTH_CLUES } from '@/data/guide';
import { HELP_LINKS } from '@/data/links';
import { MODEL_CARD } from '@/data/modelCard';
import { FOSSIL_SPECIES_CATALOG } from '@/data/speciesCatalog';
import { CREATOR } from '@/services/exportData';
import { paid } from '@/paid';
import { useMembership } from '@/services/membership';
import { COASTAL_THEME } from '@/theme/coastal';

const Section: React.FC<{ title: string; notes: GuideNote[] }> = ({ title, notes }) => (
  <View style={styles.section}>
    <Text style={styles.heading} accessibilityRole="header">{title}</Text>
    {notes.map((note) => (
      <View key={note.title}>
        <Text style={styles.noteTitle}>{note.title}</Text>
        <Text style={styles.body}>{note.body}</Text>
      </View>
    ))}
  </View>
);

const Links: React.FC<{ items: ReadonlyArray<{ title: string; url: string }> }> = ({ items }) => (
  <>
    {items.map((item) => (
      <Pressable
        key={item.url}
        accessibilityRole="link"
        style={styles.link}
        onPress={() => void Linking.openURL(item.url).catch(() => undefined)}
      >
        <Text style={styles.linkText}>{item.title}</Text>
      </Pressable>
    ))}
  </>
);

const Library: React.FC = () => {
  const { can } = useMembership();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">Reference library</Text>
      {can('library') && paid ? (
        <>
          <Text style={styles.body}>Diagrams, sizes, periods, places and look-alikes for each type of tooth, with sources.</Text>
          <Button label="Open the library" kind="primary" onPress={() => setOpen(true)} />
        </>
      ) : (
        <Locked feature="library" />
      )}
      {open && paid && can('library') ? <paid.LibraryModal onClose={() => setOpen(false)} /> : null}
    </View>
  );
};

export const GuideScreen: React.FC = () => (
  <ScrollView style={styles.container} contentContainerStyle={styles.content}>
    <Text style={styles.title} accessibilityRole="header">Guide</Text>
    <View style={styles.notice}>
      <Text style={styles.noteTitle}>What the scanner can do</Text>
      <Text style={styles.body}>
        It marks things on the surface that look like shark teeth. It cannot see through sand. It misses
        teeth and sometimes marks shells or stones, so check each one yourself.
      </Text>
    </View>
    <Section title="Scanning" notes={SCANNING_TIPS} />
    <Section title="Is it a tooth?" notes={TOOTH_CLUES} />

    <Library />

    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">Teeth to compare</Text>
      <Text style={styles.body}>
        Teeth from one shark differ by position in the jaw, and worn teeth lose their details. A museum or
        fossil club can help with a firm identification.
      </Text>
      {FOSSIL_SPECIES_CATALOG.map((species) => (
        <View key={species.id} style={styles.species}>
          <Text style={styles.noteTitle}>{species.commonName}</Text>
          <Text style={styles.scientific}>{species.scientificName}</Text>
          <Text style={styles.body}>{species.description}</Text>
          <Text style={styles.small}>Easily confused with: {species.lookalikes.join(', ')}</Text>
        </View>
      ))}
    </View>

    <Section title="Before you collect" notes={COLLECTING_NOTES} />

    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">Sources</Text>
      <Links items={GUIDE_SOURCES} />
    </View>

    <View style={styles.section}>
      <Text style={styles.heading} accessibilityRole="header">Privacy and help</Text>
      <Links items={Object.values(HELP_LINKS)} />
      <Text style={styles.small}>Links open in your browser and need a signal. Detector version {MODEL_CARD.version}.</Text>
      <Text style={styles.small}>{CREATOR}</Text>
    </View>
  </ScrollView>
);

const { colors } = COASTAL_THEME;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.abyss },
  content: { ...COASTAL_THEME.column, padding: 16, gap: 24, paddingBottom: 32 },
  title: { color: colors.textPrimary, fontSize: 24, fontWeight: '800' },
  section: { gap: 12 },
  heading: { color: colors.seafoam, fontSize: 19, fontWeight: '700' },
  notice: { backgroundColor: colors.amberDim, borderColor: colors.amber, borderWidth: 1, borderRadius: 14, padding: 14, gap: 4 },
  noteTitle: { color: colors.textPrimary, fontSize: 16, fontWeight: '700' },
  body: { color: colors.sand, fontSize: 15, lineHeight: 22 },
  species: { borderTopColor: colors.border, borderTopWidth: 1, paddingTop: 12, gap: 2 },
  scientific: { color: colors.textSecondary, fontSize: 14, fontStyle: 'italic' },
  small: { color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { color: colors.seafoam, fontSize: 15, textDecorationLine: 'underline' },
});
