import React, { useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MeasureModal } from '@/components/MeasureModal';
import { Button, Chip, Field } from '@/components/ui';
import { FOSSIL_SPECIES_CATALOG } from '@/data/speciesCatalog';
import { findDay, isValidDay, parseTags } from '@/services/collectionQuery';
import { resolvePhotoUri } from '@/services/photoStore';
import { COASTAL_THEME } from '@/theme/coastal';
import { BeachZone, CollectionEntry } from '@/types/domain';

export const ZONE_LABELS: Record<BeachZone, string> = {
  swash_line: 'Water line',
  shell_hash: 'Shell bed',
  high_tide_wrack: 'High tide line',
  dune_scarp: 'Dune edge',
  creek_gravel: 'Creek gravel',
};

interface Props {
  entry: CollectionEntry;
  onSave: (entry: CollectionEntry) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

export const FindEditor: React.FC<Props> = ({ entry, onSave, onDelete, onClose }) => {
  const [title, setTitle] = useState(entry.title);
  const [day, setDay] = useState(findDay(entry));
  const [notes, setNotes] = useState(entry.notes);
  const [tags, setTags] = useState((entry.tags ?? []).join(', '));
  const [zone, setZone] = useState(entry.beachZone);
  const [speciesId, setSpeciesId] = useState(entry.verifiedByUser ? entry.speciesId : null);
  const [length, setLength] = useState(entry.estimatedLengthMm === null ? '' : String(entry.estimatedLengthMm));
  const [lengthSource, setLengthSource] = useState(entry.lengthSource);
  const [location, setLocation] = useState(entry.location);
  const [measuring, setMeasuring] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const photo = resolvePhotoUri(entry.photoUri);
  const mm = length.trim() === '' ? null : Number(length.replace(',', '.'));

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await action();
      onClose();
    } catch {
      setProblem('This did not work. Your find has not been changed. Check free storage and try again.');
      setBusy(false);
    }
  };

  const save = () => {
    if (!isValidDay(day)) return setProblem('Enter the date as year-month-day, for example 2026-12-04, and not in the future.');
    if (mm !== null && !(mm > 0 && mm <= 300)) return setProblem('Enter a length between 0 and 300 mm, or leave it empty.');
    const species = FOSSIL_SPECIES_CATALOG.find((s) => s.id === speciesId);
    void run(() =>
      onSave({
        ...entry,
        title: title.trim() || 'Untitled find',
        discoveredOn: day,
        notes: notes.trim(),
        tags: parseTags(tags),
        beachZone: zone,
        speciesId: species?.id ?? null,
        speciesName: species?.commonName ?? (entry.verifiedByUser ? 'Not identified' : entry.speciesName),
        verifiedByUser: Boolean(species),
        estimatedLengthMm: mm,
        lengthSource: mm === null ? undefined : (lengthSource ?? 'entered'),
        location,
        updatedAtIso: new Date().toISOString(),
      })
    );
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Edit find
          </Text>
          <Button label="Close" onPress={onClose} />
        </View>
        {photo ? <Image source={{ uri: photo }} style={styles.photo} resizeMode="contain" accessibilityLabel="Photo of this find" /> : null}
        <Field label="Name" value={title} onChangeText={setTitle} maxLength={200} />
        <Field label="Date found" value={day} onChangeText={setDay} placeholder="2026-12-04" maxLength={10} />
        <View>
          <Field
            label="Length in mm"
            value={length}
            keyboardType="decimal-pad"
            maxLength={6}
            onChangeText={(v) => {
              setLength(v);
              setLengthSource('entered');
            }}
            hint={lengthSource === 'photo_scale' ? 'Estimated from a coin in the photo.' : 'Measure along the longest side.'}
          />
          {photo ? (
            <View style={styles.gap}>
              <Button label="Measure with a coin in the photo" onPress={() => setMeasuring(true)} />
            </View>
          ) : null}
        </View>
        <View>
          <Text style={styles.label}>Species</Text>
          <Text style={styles.hint}>
            Choose one only if you or an expert identified it. The scanner does not identify species.
          </Text>
          <View style={styles.row}>
            <Chip label="Not identified" selected={speciesId === null} onPress={() => setSpeciesId(null)} />
            {FOSSIL_SPECIES_CATALOG.map((s) => (
              <Chip key={s.id} label={s.commonName} selected={speciesId === s.id} onPress={() => setSpeciesId(s.id)} />
            ))}
          </View>
        </View>
        <View>
          <Text style={styles.label}>Where on the beach</Text>
          <View style={styles.row}>
            {(Object.keys(ZONE_LABELS) as BeachZone[]).map((z) => (
              <Chip key={z} label={ZONE_LABELS[z]} selected={zone === z} onPress={() => setZone(zone === z ? null : z)} />
            ))}
          </View>
        </View>
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline maxLength={10000} />
        <Field label="Tags" value={tags} onChangeText={setTags} hint="Separate tags with commas." autoCapitalize="none" />
        {location ? (
          <View>
            <Text style={styles.label}>Location</Text>
            <Text style={styles.hint}>
              {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}. Only you can see this, on this device.
            </Text>
            <View style={styles.gap}>
              <Button label="Remove location from this find" onPress={() => setLocation(null)} />
            </View>
          </View>
        ) : null}
        {problem ? (
          <Text style={styles.problem} accessibilityRole="alert">
            {problem}
          </Text>
        ) : null}
        <Button label="Save changes" kind="primary" disabled={busy} onPress={save} />
        {confirmDelete ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmText}>Delete this find and its photo? This cannot be undone.</Text>
            <View style={styles.row}>
              <Button label="Delete find" kind="danger" disabled={busy} onPress={() => void run(() => onDelete(entry.id))} />
              <Button label="Keep it" onPress={() => setConfirmDelete(false)} />
            </View>
          </View>
        ) : (
          <Button label="Delete this find" kind="danger" onPress={() => setConfirmDelete(true)} />
        )}
      </ScrollView>
      {measuring && photo ? (
        <MeasureModal
          photoUri={photo}
          onClose={() => setMeasuring(false)}
          onUse={(value) => {
            setLength(String(value));
            setLengthSource('photo_scale');
            setMeasuring(false);
          }}
        />
      ) : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COASTAL_THEME.colors.abyss },
  content: { padding: 16, paddingTop: 56, gap: 18, paddingBottom: 48 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: COASTAL_THEME.colors.textPrimary, fontSize: 22, fontWeight: '800' },
  photo: { height: 240, borderRadius: 12, backgroundColor: '#000' },
  label: { color: COASTAL_THEME.colors.sand, fontSize: 14, fontWeight: '700', marginBottom: 6 },
  hint: { color: COASTAL_THEME.colors.textSecondary, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  gap: { marginTop: 8 },
  problem: { color: COASTAL_THEME.colors.coral, fontSize: 15, fontWeight: '600' },
  confirm: { gap: 4 },
  confirmText: { color: COASTAL_THEME.colors.textPrimary, fontSize: 15 },
});
