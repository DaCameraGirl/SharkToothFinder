import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Page, pageText } from '@/components/Page';
import { Button, Chip, Field } from '@/components/ui';
import { categoriesOf, COMPLETENESS_LABELS, CONDITION_LABELS, METHOD_LABELS, nextCatalogNumber, sameCatalogNumber } from '@/services/specimen';
import { persistPhoto, resolvePhotoUri } from '@/services/photoStore';
import { CollectionEntry, Completeness, Condition, SpecimenPhoto, SpecimenRecord } from '@/types/domain';

interface Props {
  entryId: string;
  value: SpecimenRecord;
  entries: CollectionEntry[];
  onDone: (next: SpecimenRecord) => void;
  /** Gets the photos that were added here and are now not wanted. */
  onClose: (added: SpecimenPhoto[]) => void;
}

const MOST_PHOTOS = 8;

/** The collector's record of a find: number, category, condition, geology, more photos and opinions. */
export const SpecimenEditor: React.FC<Props> = ({ entryId, value, entries, onDone, onClose }) => {
  const [draft, setDraft] = useState(value);
  const [opinion, setOpinion] = useState('');
  const [method, setMethod] = useState<'own' | 'expert'>('own');
  const [message, setMessage] = useState('');
  const change = (part: Partial<SpecimenRecord>) => setDraft((d) => ({ ...d, ...part }));
  const categories = categoriesOf(entries);
  const twin = sameCatalogNumber(entries, entryId, draft.catalogNumber ?? '');
  const photos = draft.photos ?? [];

  const addPhotos = async () => {
    setMessage('');
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, quality: 1 });
      if (picked.canceled) return;
      const added: SpecimenPhoto[] = [];
      for (const [i, asset] of picked.assets.slice(0, MOST_PHOTOS - photos.length).entries()) {
        const id = `p${Date.now()}${i}`;
        added.push({ id, uri: await persistPhoto(asset.uri, `${entryId}_${id}`), caption: '' });
      }
      change({ photos: [...photos, ...added] });
      if (picked.assets.length > added.length) setMessage(`A find holds up to ${MOST_PHOTOS} extra photos. The rest were not added.`);
    } catch {
      setMessage('The photo could not be added. Check free storage and try again.');
    }
  };

  const done = () => {
    const text = (v?: string) => v?.trim() || undefined;
    const note = opinion.trim();
    onDone({
      ...draft,
      catalogNumber: text(draft.catalogNumber),
      category: text(draft.category),
      formation: text(draft.formation),
      geologicAge: text(draft.geologicAge),
      geologyNotes: text(draft.geologyNotes),
      ...(note
        ? { identifications: [...(draft.identifications ?? []), { id: `i${Date.now()}`, atIso: new Date().toISOString(), method, outcome: 'possible' as const, types: [note.slice(0, 200)], reasons: [], note: '' }] }
        : {}),
    });
  };

  return (
    <Page title="Collector record" closeLabel="Cancel" onClose={() => onClose(photos.filter((p) => !value.photos?.some((v) => v.id === p.id)))}>
      <View style={styles.gap}>
        <Field label="Collection number" value={draft.catalogNumber ?? ''} onChangeText={(catalogNumber) => change({ catalogNumber })} maxLength={60} autoCapitalize="characters" autoCorrect={false} />
        {twin ? <Text style={pageText.problem}>“{twin.title}” already has this number.</Text> : null}
        <Button label={`Use ${nextCatalogNumber(entries)}`} onPress={() => change({ catalogNumber: nextCatalogNumber(entries) })} />
      </View>
      <View style={styles.gap}>
        <Field label="Category" value={draft.category ?? ''} onChangeText={(category) => change({ category })} maxLength={60} hint="Your own groups, such as a beach, a trade box or a display case." />
        <View style={pageText.row}>
          {categories.map((c) => (
            <Chip key={c} label={c} selected={draft.category === c} onPress={() => change({ category: draft.category === c ? '' : c })} />
          ))}
        </View>
      </View>
      <Pick label="Condition" options={CONDITION_LABELS} value={draft.condition} onPick={(condition) => change({ condition: condition as Condition | undefined })} />
      <Pick label="Completeness" options={COMPLETENESS_LABELS} value={draft.completeness} onPick={(completeness) => change({ completeness: completeness as Completeness | undefined })} />

      <Text style={pageText.heading}>Geology</Text>
      <Text style={pageText.small}>A loose tooth on a beach has usually been moved, so its age cannot be read from where it lay. Write down who or what your information comes from.</Text>
      <Field label="Formation" value={draft.formation ?? ''} onChangeText={(formation) => change({ formation })} maxLength={200} />
      <Field label="Geologic age" value={draft.geologicAge ?? ''} onChangeText={(geologicAge) => change({ geologicAge })} maxLength={200} />
      <Field label="Geology notes" value={draft.geologyNotes ?? ''} onChangeText={(geologyNotes) => change({ geologyNotes })} multiline maxLength={10000} />

      <Text style={pageText.heading}>More photos</Text>
      {photos.map((p, i) => (
        <View key={p.id} style={pageText.panel}>
          <Image source={{ uri: resolvePhotoUri(p.uri) ?? undefined }} style={styles.photo} resizeMode="contain" accessibilityLabel={`Extra photo ${i + 1}`} />
          <Field label={`Caption of photo ${i + 1}`} value={p.caption} maxLength={200} onChangeText={(caption) => change({ photos: photos.map((x) => (x.id === p.id ? { ...x, caption } : x)) })} />
          <Button label={`Remove photo ${i + 1}`} kind="danger" onPress={() => change({ photos: photos.filter((x) => x.id !== p.id) })} />
        </View>
      ))}
      <Button label="Add photos" disabled={photos.length >= MOST_PHOTOS} onPress={() => void addPhotos()} />
      {message ? <Text style={pageText.body}>{message}</Text> : null}

      <Text style={pageText.heading}>Add an opinion</Text>
      <View style={pageText.row}>
        {(['own', 'expert'] as const).map((m) => (
          <Chip key={m} label={METHOD_LABELS[m]} selected={method === m} onPress={() => setMethod(m)} />
        ))}
      </View>
      <Field label="What it is thought to be" value={opinion} onChangeText={setOpinion} maxLength={200} hint="For an expert, add the name and place. It joins the identification history." />
      <Button label="Keep this record" kind="primary" onPress={done} />
    </Page>
  );
};

const Pick: React.FC<{ label: string; options: Record<string, string>; value?: string; onPick: (v: string | undefined) => void }> = ({ label, options, value, onPick }) => (
  <View style={styles.gap}>
    <Text style={pageText.heading}>{label}</Text>
    <View style={pageText.row}>
      {Object.entries(options).map(([key, text]) => (
        <Chip key={key} label={text} selected={value === key} onPress={() => onPick(value === key ? undefined : key)} />
      ))}
    </View>
  </View>
);

const styles = StyleSheet.create({ gap: { gap: 8 }, photo: { height: 180, borderRadius: 10, backgroundColor: '#000' } });
