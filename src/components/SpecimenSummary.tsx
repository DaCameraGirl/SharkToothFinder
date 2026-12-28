import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { pageText } from '@/components/Page';
import { resolvePhotoUri } from '@/services/photoStore';
import { COMPLETENESS_LABELS, CONDITION_LABELS, measurementLines, METHOD_LABELS } from '@/services/specimen';
import { SpecimenRecord } from '@/types/domain';

/** Everything recorded about a find. Shown to everyone, so a record stays readable after a membership ends. */
export const SpecimenSummary: React.FC<{ value: SpecimenRecord }> = ({ value: s }) => {
  const facts = [
    s.catalogNumber,
    s.category,
    s.condition && `Condition: ${CONDITION_LABELS[s.condition].toLowerCase()}`,
    s.completeness && COMPLETENESS_LABELS[s.completeness],
    s.formation && `Formation: ${s.formation}`,
    s.geologicAge && `Age, as recorded: ${s.geologicAge}`,
    s.geologyNotes,
  ].filter(Boolean);
  const latest = s.measurements?.at(-1);
  return (
    <>
      {facts.map((f) => (
        <Text key={f} style={pageText.body}>
          {f}
        </Text>
      ))}
      {s.photos?.length ? (
        <View style={pageText.row}>
          {s.photos.map((p) => (
            <Image key={p.id} source={{ uri: resolvePhotoUri(p.uri) ?? undefined }} style={styles.thumb} accessibilityLabel={p.caption || 'Extra photo'} />
          ))}
        </View>
      ) : null}
      {latest ? (
        <View>
          <Text style={pageText.strong}>Measured {latest.atIso.slice(0, 10)}</Text>
          {measurementLines(latest).map((l) => (
            <Text key={l.label} style={pageText.small}>
              {l.label}: {l.text}
            </Text>
          ))}
          {s.measurements!.length > 1 ? <Text style={pageText.small}>{s.measurements!.length - 1} earlier kept.</Text> : null}
        </View>
      ) : null}
      {s.identifications?.length ? (
        <View>
          <Text style={pageText.strong}>Identification history</Text>
          {[...s.identifications].reverse().map((i) => (
            <Text key={i.id} style={pageText.small}>
              {i.atIso.slice(0, 10)}, {METHOD_LABELS[i.method].toLowerCase()}:{' '}
              {i.outcome === 'not_a_tooth' ? 'probably not a shark tooth' : i.types.length ? i.types.join(', ') : 'inconclusive'}
              {i.note ? `. ${i.note}` : ''}
            </Text>
          ))}
        </View>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({ thumb: { width: 76, height: 76, borderRadius: 8, backgroundColor: '#000' } });
