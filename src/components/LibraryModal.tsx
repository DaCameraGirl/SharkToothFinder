import React, { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Page, pageText } from '@/components/Page';
import { ToothDrawing } from '@/components/ToothDrawing';
import { Button, Field } from '@/components/ui';
import { LIBRARY_LIMITS, SourceKey, SOURCES, TOOTH_PARTS, TOOTH_TYPES, ToothType, toothType } from '@/data/toothTypes';
import { buildLibraryPage } from '@/services/libraryPage';
import { savePdf } from '@/services/shareFiles';
import { COASTAL_THEME } from '@/theme/coastal';

const NO_FIGURE = 'No sourced figure';

export function searchLibrary(text: string): ToothType[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return TOOTH_TYPES.filter((t) => {
    const all = [t.name, t.scientific, t.summary, t.period?.text, t.places?.text, ...t.features.map((f) => f.text)].join(' ').toLowerCase();
    return words.every((w) => all.includes(w));
  });
}

/** Everything here is part of the app, so it opens without a signal. The PDF is for reading elsewhere. */
export const LibraryModal: React.FC<{ startId?: string; onClose: () => void }> = ({ startId, onClose }) => {
  const [openId, setOpenId] = useState<string | null>(startId ?? null);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const shown = useMemo(() => searchLibrary(search), [search]);
  const open = toothType(openId);

  const download = () => {
    setMessage('Making the file…');
    savePdf('shark-tooth-reference', buildLibraryPage(new Date().toISOString())).then(
      () => setMessage('The reference is ready to keep or print.'),
      () => setMessage('This did not work. The library here still opens without a signal.')
    );
  };

  if (open) {
    return (
      <Page scrollKey={open.id} title={open.name} onClose={onClose}>
        <Button label="All tooth types" onPress={() => setOpenId(null)} />
        <TypePage type={open} onOpen={setOpenId} />
      </Page>
    );
  }
  return (
    <Page scrollKey="all" title="Reference library" onClose={onClose}>
      <Text style={pageText.body}>Works without a signal. Every fact names its source.</Text>
      <Field label="Search the library" placeholder="Name, period, place or feature" value={search} onChangeText={setSearch} autoCorrect={false} />
      {shown.map((t) => (
        <Pressable key={t.id} style={styles.card} onPress={() => setOpenId(t.id)} accessibilityRole="button" accessibilityLabel={`${t.name}. ${t.summary}`}>
          <ToothDrawing outline={t.drawing} size={64} label={`Diagram of a ${t.name} tooth`} />
          <View style={styles.cardText}>
            <Text style={pageText.strong}>{t.name}</Text>
            <Text style={styles.scientific}>{t.scientific}</Text>
            <Text style={pageText.small}>{t.summary}</Text>
          </View>
        </Pressable>
      ))}
      {shown.length === 0 ? <Text style={pageText.body}>Nothing matches. Try one word, such as Miocene or smooth.</Text> : null}

      <Text style={pageText.heading}>Parts of a tooth</Text>
      {TOOTH_PARTS.map((p) => (
        <View key={p.term}>
          <Text style={pageText.strong}>{p.term}</Text>
          <Text style={pageText.small}>{p.meaning}</Text>
        </View>
      ))}
      <Text style={pageText.heading}>What a tooth cannot tell you</Text>
      {LIBRARY_LIMITS.map((l) => (
        <Text key={l} style={pageText.body}>
          {l}
        </Text>
      ))}
      <Button label="Save the library as a PDF" onPress={download} />
      {message ? (
        <Text style={pageText.body} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
    </Page>
  );
};

const Source: React.FC<{ of: SourceKey }> = ({ of }) => <Text style={pageText.small}>Source: {SOURCES[of].title}</Text>;

const TypePage: React.FC<{ type: ToothType; onOpen: (id: string) => void }> = ({ type, onOpen }) => {
  const used = [...new Set([...type.features, type.size, type.period, type.places, ...type.confusedWith].flatMap((f) => (f ? [f.source] : [])))];
  return (
    <>
      <View style={styles.figure}>
        <ToothDrawing outline={type.drawing} size={170} label={`Diagram of a ${type.name} tooth`} />
        <Text style={pageText.small}>Simplified diagram of the back, not a real specimen</Text>
      </View>
      <Text style={styles.scientific}>{type.scientific}</Text>
      <Text style={pageText.body}>{type.summary}</Text>

      <Text style={pageText.heading}>What to look for</Text>
      {type.features.map((f) => (
        <View key={f.text}>
          <Text style={pageText.body}>{f.text}</Text>
          <Source of={f.source} />
        </View>
      ))}
      {([['Size', type.size], ['Period', type.period], ['Where they are found', type.places]] as const).map(([label, fact]) => (
        <View key={label}>
          <Text style={pageText.heading}>{label}</Text>
          <Text style={pageText.body}>{fact?.text ?? NO_FIGURE}</Text>
          {fact ? <Source of={fact.source} /> : null}
        </View>
      ))}
      {type.confusedWith.length ? <Text style={pageText.heading}>Easily confused with</Text> : null}
      {type.confusedWith.map((c) => (
        <View key={c.typeId} style={pageText.panel}>
          <Text style={pageText.strong}>{toothType(c.typeId)!.name}</Text>
          <Text style={pageText.body}>{c.how}</Text>
          <Source of={c.source} />
          <Button label={`Open ${toothType(c.typeId)!.name}`} onPress={() => onOpen(c.typeId)} />
        </View>
      ))}
      <Text style={pageText.heading}>Sources</Text>
      {used.map((s) => (
        <Pressable key={s} style={styles.link} accessibilityRole="link" onPress={() => void Linking.openURL(SOURCES[s].url).catch(() => undefined)}>
          <Text style={styles.linkText}>{SOURCES[s].title}</Text>
        </Pressable>
      ))}
    </>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 14, padding: 12, borderRadius: 14, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border, alignItems: 'center' },
  cardText: { flex: 1, gap: 2 },
  scientific: { color: C.textSecondary, fontSize: 14, fontStyle: 'italic' },
  figure: { alignItems: 'center', gap: 6 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { color: C.seafoam, fontSize: 15, textDecorationLine: 'underline' },
});
