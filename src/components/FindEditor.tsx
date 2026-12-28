import React, { useState } from 'react';
import { Image, Modal, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnalyzeModal } from '@/components/AnalyzeModal';
import { ExportModal } from '@/components/ExportModal';
import { IdentifyModal } from '@/components/IdentifyModal';
import { Locked } from '@/components/Locked';
import { MeasureModal } from '@/components/MeasureModal';
import { SpecimenEditor } from '@/components/SpecimenEditor';
import { SpecimenSummary } from '@/components/SpecimenSummary';
import { Button, Chip, Field } from '@/components/ui';
import { TOOTH_TYPES } from '@/data/toothTypes';
import { findDay, isValidDay, parseTags } from '@/services/collectionQuery';
import { useMembership } from '@/services/membership';
import { deletePhoto, resolvePhotoUri } from '@/services/photoStore';
import { computeRecord, photosOf, ZONE_LABELS } from '@/services/specimen';
import { COASTAL_THEME } from '@/theme/coastal';
import { BeachZone, CollectionEntry, SpecimenRecord } from '@/types/domain';

interface Props {
  entry: CollectionEntry;
  /** The whole collection, for categories and numbers that are already in use. */
  entries: CollectionEntry[];
  onSave: (entry: CollectionEntry) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

export const FindEditor: React.FC<Props> = ({ entry, entries, onSave, onDelete, onClose }) => {
  const [title, setTitle] = useState(entry.title);
  const [day, setDay] = useState(findDay(entry));
  const [notes, setNotes] = useState(entry.notes);
  const [tags, setTags] = useState((entry.tags ?? []).join(', '));
  const [zone, setZone] = useState(entry.beachZone);
  const [speciesId, setSpeciesId] = useState(entry.verifiedByUser ? entry.speciesId : null);
  const [length, setLength] = useState(entry.estimatedLengthMm === null ? '' : String(entry.estimatedLengthMm));
  const [lengthSource, setLengthSource] = useState(entry.lengthSource);
  const [location, setLocation] = useState(entry.location);
  const [specimen, setSpecimen] = useState<SpecimenRecord>(entry.specimen ?? {});
  const [tool, setTool] = useState<'measure' | 'analyze' | 'identify' | 'record' | 'export' | null>(null);
  const { can } = useMembership();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const photo = resolvePhotoUri(entry.photoUri);
  const mm = length.trim() === '' ? null : Number(length.replace(',', '.'));

  /** Deletes photo files that are in `from` but no longer in `keep`. */
  const dropPhotos = (from: SpecimenRecord | undefined, keep: SpecimenRecord | undefined) => {
    for (const p of from?.photos ?? []) if (!keep?.photos?.some((k) => k.id === p.id)) deletePhoto(p.uri);
  };
  /** Leaves without saving, so photos added since then are not kept. */
  const leave = () => {
    // A running save still needs these files.
    if (busy) return;
    dropPhotos(specimen, entry.specimen);
    onClose();
  };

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

  const recorded = Object.values(specimen).some((v) => v !== undefined && v !== false && !(Array.isArray(v) && v.length === 0));
  const species = TOOTH_TYPES.find((s) => s.id === speciesId);
  /** The find as it stands on this screen, saved or not. */
  const edited: CollectionEntry = {
    ...entry,
    title: title.trim() || 'Untitled find',
    discoveredOn: day,
    notes: notes.trim(),
    tags: parseTags(tags),
    beachZone: zone,
    speciesId: species?.id ?? null,
    speciesName: species?.name ?? (entry.verifiedByUser ? 'Not identified' : entry.speciesName),
    verifiedByUser: Boolean(species),
    estimatedLengthMm: mm,
    lengthSource: mm === null ? undefined : (lengthSource ?? 'entered'),
    location,
    specimen: recorded ? specimen : undefined,
  };
  const checked = (): boolean => {
    const wrong = !isValidDay(day)
      ? 'Enter the date as year-month-day, for example 2026-12-04, and not in the future.'
      : mm !== null && !(mm > 0 && mm <= 300)
        ? 'Enter a length between 0 and 300 mm, or leave it empty.'
        : '';
    setProblem(wrong);
    return !wrong;
  };
  const save = () => {
    if (!checked()) return;
    void run(async () => {
      await onSave({ ...edited, updatedAtIso: new Date().toISOString() });
      dropPhotos(entry.specimen, specimen);
      dropPhotos(specimen, recorded ? specimen : undefined);
    });
  };

  return (
    <Modal visible animationType="slide" onRequestClose={leave}>
      <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            Edit find
          </Text>
          <Button label="Close" disabled={busy} onPress={leave} />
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
          {photo && can('measure') ? (
            <View style={styles.gap}>
              <Button label="Measure with a coin in the photo" onPress={() => setTool('measure')} />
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
            {TOOTH_TYPES.map((s) => (
              <Chip key={s.id} label={s.name} selected={speciesId === s.id} onPress={() => setSpeciesId(s.id)} />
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
        <View style={styles.section}>
          <Text style={styles.label}>Study and record</Text>
          <SpecimenSummary value={specimen} />
          {can('records') ? (
            <View style={styles.row}>
              <Button label="Identify" onPress={() => setTool('identify')} />
              {photosOf({ ...entry, specimen }).length ? <Button label="Analyze" onPress={() => setTool('analyze')} /> : null}
              <Button label="Collector record" onPress={() => setTool('record')} />
            </View>
          ) : (
            <Locked feature="records" />
          )}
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
              <View style={styles.protect}>
                <Switch
                  value={Boolean(specimen.placeProtected)}
                  onValueChange={(on) => setSpecimen({ ...specimen, placeProtected: on || undefined })}
                  accessibilityLabel="Protect this place"
                />
                <Text style={[styles.hint, styles.shrink]}>Protect this place. It stays out of every report, table and data file, whatever is chosen there.</Text>
              </View>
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
        <Button label="Report or export this find" disabled={busy} onPress={() => checked() && setTool('export')} />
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
      </SafeAreaView>
      {tool === 'measure' && photo ? (
        <MeasureModal
          photoUri={photo}
          onClose={() => setTool(null)}
          onUse={(value) => {
            setLength(String(value));
            setLengthSource('photo_scale');
            setTool(null);
          }}
        />
      ) : null}
      {tool === 'analyze' ? (
        <AnalyzeModal
          photos={photosOf({ ...entry, specimen })}
          previous={specimen.measurements?.at(-1) ?? null}
          onClose={() => setTool(null)}
          onDone={(record) => {
            setSpecimen({ ...specimen, measurements: [...(specimen.measurements ?? []), record] });
            setLength(String(record.correctedLengthMm ?? computeRecord(record)!.length.value));
            setLengthSource(record.correctedLengthMm === null ? 'photo_scale' : 'entered');
            setTool(null);
          }}
        />
      ) : null}
      {tool === 'identify' ? (
        <IdentifyModal
          photoUri={photo}
          measurement={specimen.measurements?.at(-1) ?? null}
          onClose={() => setTool(null)}
          onDone={(record) => {
            setSpecimen({ ...specimen, identifications: [...(specimen.identifications ?? []), record] });
            setTool(null);
          }}
        />
      ) : null}
      {tool === 'record' ? (
        <SpecimenEditor
          entryId={entry.id}
          value={specimen}
          entries={entries}
          onClose={(added) => {
            for (const p of added) deletePhoto(p.uri);
            setTool(null);
          }}
          onDone={(next) => {
            setSpecimen(next);
            setTool(null);
          }}
        />
      ) : null}
      {tool === 'export' ? <ExportModal entries={[edited]} onClose={() => setTool(null)} /> : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: COASTAL_THEME.colors.abyss },
  content: { padding: 16, gap: 18, paddingBottom: 48 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: COASTAL_THEME.colors.textPrimary, fontSize: 22, fontWeight: '800' },
  photo: { height: 240, borderRadius: 12, backgroundColor: '#000' },
  label: { color: COASTAL_THEME.colors.sand, fontSize: 14, fontWeight: '700', marginBottom: 6 },
  hint: { color: COASTAL_THEME.colors.textSecondary, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  gap: { marginTop: 8, gap: 10 },
  section: { gap: 8 },
  protect: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  shrink: { flexShrink: 1 },
  problem: { color: COASTAL_THEME.colors.coral, fontSize: 15, fontWeight: '600' },
  confirm: { gap: 4 },
  confirmText: { color: COASTAL_THEME.colors.textPrimary, fontSize: 15 },
});
