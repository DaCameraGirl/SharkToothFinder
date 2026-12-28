import React, { useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LibraryModal } from '@/components/LibraryModal';
import { Page, pageText } from '@/components/Page';
import { ToothDrawing } from '@/components/ToothDrawing';
import { Button, Chip, Field } from '@/components/ui';
import { Character, CHARACTERS } from '@/data/toothTypes';
import { identify, ObjectCheck, Observations, observationsFromShape } from '@/services/identify';
import { computeRecord } from '@/services/specimen';
import { COASTAL_THEME } from '@/theme/coastal';
import { IdentificationRecord, MeasurementRecord } from '@/types/domain';

interface Props {
  photoUri: string | null;
  measurement: MeasurementRecord | null;
  onDone: (record: IdentificationRecord) => void;
  onClose: () => void;
}

const KEYS = Object.keys(CHARACTERS) as Character[];

/** Asks what the person sees and compares it with the library. It never names a species as certain. */
export const IdentifyModal: React.FC<Props> = ({ photoUri, measurement, onDone, onClose }) => {
  const shape = useMemo(() => (measurement ? computeRecord(measurement) : null), [measurement]);
  const measured = useMemo(() => (shape && !measurement?.missing.length ? observationsFromShape(shape) : {}), [shape, measurement]);
  const [seen, setSeen] = useState<Observations>(measured);
  const [object, setObject] = useState<ObjectCheck>({});
  const [worn, setWorn] = useState(false);
  const [note, setNote] = useState('');
  const [reading, setReading] = useState<string | null>(null);

  const result = identify(seen, object, { worn, heightMm: shape?.height.value });
  const answer = (key: Character, value: string) => setSeen((now) => ({ ...now, [key]: now[key] === value ? undefined : value }));
  const keep = () =>
    onDone({
      id: `i${Date.now()}`,
      atIso: new Date().toISOString(),
      method: 'assistant',
      outcome: result.outcome,
      types: result.candidates.map((c) => c.type.name),
      reasons: result.candidates.length ? result.candidates.map((c) => `${c.type.name}: ${[...c.agrees, ...c.disagrees].join(', ')}`) : [result.headline],
      note: note.trim(),
    });

  return (
    <Page
      title="Identify"
      closeLabel="Cancel"
      onClose={onClose}
      top={photoUri ? <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="contain" accessibilityLabel="Photo of this find" /> : null}
    >
      <Text style={pageText.body}>
        Look at the tooth itself, not only the photo. Skip what you cannot see. The app compares your answers with its library. It does not
        recognize the tooth by itself.
      </Text>

      <Question
        text="Is there a glossy crown and a duller root?"
        options={{ yes: 'Yes', crown_only: 'Only a crown', no: 'No', unsure: 'Not sure' }}
        value={object.crownAndRoot}
        onPick={(v) => setObject({ ...object, crownAndRoot: v as ObjectCheck['crownAndRoot'] })}
      />
      <Question
        text="Does it have ribs, layers or a curve like a bowl?"
        options={{ yes: 'Yes', no: 'No', unsure: 'Not sure' }}
        value={object.shellLike}
        onPick={(v) => setObject({ ...object, shellLike: v as ObjectCheck['shellLike'] })}
      />
      <Question text="Is it worn smooth by the water?" options={{ yes: 'Yes', no: 'No' }} value={worn ? 'yes' : 'no'} onPick={(v) => setWorn(v === 'yes')} />
      {KEYS.map((key) => (
        <Question
          key={key}
          text={CHARACTERS[key].question}
          hint={measured[key] && seen[key] === measured[key] ? 'Filled in from your measurement. Change it if it looks wrong.' : result.nextQuestion === key ? 'This answer would help most.' : undefined}
          options={{ ...CHARACTERS[key].options, unsure: 'Not sure' }}
          value={seen[key]}
          onPick={(v) => answer(key, v)}
        />
      ))}

      <View style={pageText.panel} accessibilityLiveRegion="polite">
        <Text style={styles.headline}>{result.headline}</Text>
        <Text style={pageText.body}>{result.explanation}</Text>
        {result.outcome === 'inconclusive' && result.stillPossible.length ? <Text style={pageText.small}>Still possible: {result.stillPossible.join(', ')}.</Text> : null}
        {result.nextQuestion && result.outcome !== 'not_a_tooth' ? <Text style={pageText.small}>Best next question: {CHARACTERS[result.nextQuestion].question}</Text> : null}
      </View>
      {result.candidates.map((c) => (
        <View key={c.type.id} style={[pageText.panel, styles.candidate]}>
          <ToothDrawing outline={c.type.drawing} size={76} label={`Diagram of a ${c.type.name} tooth`} />
          <View style={styles.text}>
            <Text style={pageText.strong}>{c.type.name}</Text>
            <Text style={pageText.small}>{c.level === 'fits' ? 'Fits all your answers' : 'Possible, with something against it'}. Closest: {c.form.name.toLowerCase()}.</Text>
            <Text style={pageText.body}>For it: {c.agrees.join(', ')}.</Text>
            {c.disagrees.length ? <Text style={pageText.body}>Against it: {c.disagrees.join(', ')}.</Text> : null}
            <Button label={`Read about ${c.type.name}`} onPress={() => setReading(c.type.id)} />
          </View>
        </View>
      ))}
      <Field label="Your note" value={note} onChangeText={setNote} multiline maxLength={2000} />
      <Text style={pageText.small}>
        Keeping this adds it to the history of the find. It does not set the species. Choose one yourself once you or an expert are satisfied.
      </Text>
      <Button label="Keep in history" kind="primary" onPress={keep} />
      {reading ? <LibraryModal startId={reading} onClose={() => setReading(null)} /> : null}
    </Page>
  );
};

const Question: React.FC<{ text: string; hint?: string; options: Record<string, string>; value?: string; onPick: (v: string) => void }> = ({ text, hint, options, value, onPick }) => (
  <View style={styles.question} accessibilityLabel={text}>
    <Text style={pageText.strong}>{text}</Text>
    {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    <View style={pageText.row}>
      {Object.entries(options).map(([key, label]) => (
        <Chip key={key} label={label} selected={value === key} onPress={() => onPick(key)} />
      ))}
    </View>
  </View>
);

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  photo: { height: 170, backgroundColor: '#000' },
  question: { gap: 8 },
  hint: { color: C.seafoam, fontSize: 14 },
  headline: { color: C.textPrimary, fontSize: 19, fontWeight: '800' },
  candidate: { flexDirection: 'row', gap: 14 },
  text: { flex: 1, gap: 6 },
});
