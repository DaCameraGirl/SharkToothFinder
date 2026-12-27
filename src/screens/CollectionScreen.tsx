import React, { useMemo, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { CompareModal } from '@/components/CompareModal';
import { ExportModal } from '@/components/ExportModal';
import { FilterBar } from '@/components/FilterBar';
import { FindEditor } from '@/components/FindEditor';
import { InsightsModal } from '@/components/InsightsModal';
import { Locked } from '@/components/Locked';
import { Page } from '@/components/Page';
import { Button, Chip, Field } from '@/components/ui';
import { BackupError } from '@/services/backupFormat';
import { createBackup, restoreBackup } from '@/services/backupService';
import { CollectionQuery, collectionStats, DEFAULT_QUERY, findDay, queryCollection, SortKey } from '@/services/collectionQuery';
import { useMembership } from '@/services/membership';
import { resolvePhotoUri } from '@/services/photoStore';
import { readImageFrame } from '@/services/pixelReader';
import { groupSimilar, photoFingerprint } from '@/services/similarPhotos';
import { typeName } from '@/services/specimen';
import { COASTAL_THEME } from '@/theme/coastal';
import { CollectionEntry } from '@/types/domain';

interface CollectionScreenProps {
  entries: CollectionEntry[];
  onSaveEntry: (entry: CollectionEntry) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onRestored: (entries: CollectionEntry[]) => void;
}

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'newest', label: 'Newest' },
  { key: 'oldest', label: 'Oldest' },
  { key: 'longest', label: 'Longest' },
  { key: 'name', label: 'Name' },
];

/** Older versions saved a guess as the species, so an unconfirmed one is never shown as fact. */
function speciesLine(entry: CollectionEntry): string {
  return entry.speciesId && !entry.verifiedByUser ? `Not confirmed, compare with ${entry.speciesName}` : entry.verifiedByUser ? typeName(entry) : entry.speciesName;
}

/** Reads the photos one at a time, because each one is decoded in memory. */
async function findRepeats(entries: CollectionEntry[]): Promise<{ groups: string[][]; unread: number }> {
  const prints = [];
  let unread = 0;
  for (const e of entries) {
    const uri = resolvePhotoUri(e.photoUri);
    try {
      if (!uri) throw new Error('No photo');
      prints.push({ id: e.id, print: photoFingerprint(await readImageFrame(uri, 48)) });
    } catch {
      unread += 1;
    }
  }
  return { groups: groupSimilar(prints), unread };
}

const finds = (n: number) => (n === 1 ? '1 find' : `${n} finds`);

export const CollectionScreen: React.FC<CollectionScreenProps> = ({ entries, onSaveEntry, onDeleteEntry, onRestored }) => {
  const [query, setQuery] = useState<CollectionQuery>(DEFAULT_QUERY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [backupOpen, setBackupOpen] = useState(false);
  /** Ids picked for comparing, or null when not comparing. */
  const [picked, setPicked] = useState<string[] | null>(null);
  const [repeats, setRepeats] = useState<{ groups: string[][]; unread: number } | 'working' | null>(null);

  const { can } = useMembership();
  const [page, setPage] = useState<'insights' | 'export' | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [lockedCompare, setLockedCompare] = useState(false);

  const similar = useMemo(() => (repeats && repeats !== 'working' ? repeats.groups.flat() : []), [repeats]);
  const shown = useMemo(() => {
    if (!similar.length) return queryCollection(entries, query);
    return similar.flatMap((id) => entries.filter((e) => e.id === id));
  }, [entries, query, similar]);
  const stats = useMemo(() => collectionStats(entries), [entries]);
  const editing = entries.find((e) => e.id === editingId) ?? null;
  const pair = (picked ?? []).flatMap((id) => entries.filter((e) => e.id === id));
  const pick = (id: string) =>
    setPicked((now) => (now?.includes(id) ? now.filter((x) => x !== id) : [...(now ?? []), id].slice(-2)));
  const lookForRepeats = async () => {
    setRepeats('working');
    setRepeats(await findRepeats(entries));
  };
  const change = (part: Partial<CollectionQuery>) => setQuery((q) => ({ ...q, ...part }));

  return (
    <View style={styles.container}>
      <FlatList
        data={shown}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Text style={styles.title} accessibilityRole="header">
                My finds
              </Text>
              <Button label={backupOpen ? 'Hide backup' : 'Backup'} onPress={() => setBackupOpen(!backupOpen)} />
            </View>
            {entries.length > 0 ? (
              <View style={styles.row}>
                <Button label="Insights" onPress={() => setPage('insights')} />
                <Button label="Report and export" onPress={() => setPage('export')} />
              </View>
            ) : null}
            <Text style={styles.stats}>
              {finds(stats.total)}
              {stats.total > 0
                ? ` on ${stats.days === 1 ? '1 day' : `${stats.days} days`}, ${stats.confirmed} identified by you${
                    stats.longestMm === null ? '' : `, longest ${stats.longestMm} mm`
                  }`
                : ''}
              . Stored only on this device.
            </Text>
            {backupOpen ? <BackupPanel entries={entries} onRestored={onRestored} /> : null}
            {entries.length > 0 ? (
              <>
                <Field
                  label="Search"
                  placeholder="Name, notes or tag"
                  value={query.text}
                  onChangeText={(text) => change({ text })}
                  autoCorrect={false}
                />
                <View style={styles.row}>
                  <Chip label="Favorites" selected={query.favoritesOnly} onPress={() => change({ favoritesOnly: !query.favoritesOnly })} />
                  {SORTS.map((s) => (
                    <Chip key={s.key} label={s.label} selected={query.sort === s.key} onPress={() => change({ sort: s.key })} />
                  ))}
                  <Chip label="Filters" selected={filtersOpen} onPress={() => setFiltersOpen(!filtersOpen)} />
                </View>
                {filtersOpen ? <FilterBar entries={entries} query={query} onChange={change} /> : null}
                {shown.length !== entries.length ? <Text style={styles.stats}>{finds(shown.length)} shown. Report and export uses these.</Text> : null}
              </>
            ) : null}
            {entries.length > 1 ? (
              <View style={styles.row}>
                <Chip label="Compare two" selected={picked !== null} onPress={() => (can('compare') ? setPicked(picked ? null : []) : setLockedCompare(!lockedCompare))} />
                <Chip
                  label="Look for repeats"
                  selected={repeats !== null}
                  onPress={() => (repeats ? setRepeats(null) : void lookForRepeats())}
                />
              </View>
            ) : null}
            {lockedCompare && !can('compare') ? <Locked feature="compare" /> : null}
            {picked !== null ? <Text style={styles.stats}>Tap two finds to see them side by side.</Text> : null}
            {repeats ? (
              <Text style={styles.stats} accessibilityLiveRegion="polite">
                {repeats === 'working'
                  ? 'Looking through your photos…'
                  : `${
                      similar.length
                        ? 'These photos look alike. They may be the same tooth saved twice. Compare them before deleting one.'
                        : 'No photos look alike.'
                    }${repeats.unread ? ` ${finds(repeats.unread)} had no readable photo.` : ''}`}
              </Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{entries.length === 0 ? 'No finds yet' : 'Nothing matches'}</Text>
            <Text style={styles.emptyBody}>
              {entries.length === 0
                ? 'Scan the sand or open a photo, tap a box, then save it here.'
                : 'Try another word, or turn Favorites and filters off.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <FindCard
            entry={item}
            picked={picked?.includes(item.id)}
            onOpen={() => (picked ? pick(item.id) : setEditingId(item.id))}
            onToggleFavorite={() => void onSaveEntry({ ...item, favorite: !item.favorite }).catch(() => undefined)}
          />
        )}
      />
      {pair.length === 2 ? (
        <CompareModal pair={[pair[0]!, pair[1]!]} onClose={() => setPicked([])} />
      ) : null}
      {editing ? (
        <FindEditor
          key={editing.id}
          entry={editing}
          entries={entries}
          onSave={onSaveEntry}
          onDelete={onDeleteEntry}
          onClose={() => setEditingId(null)}
        />
      ) : null}
      {page === 'insights' ? <InsightsPage entries={entries} onClose={() => setPage(null)} /> : null}
      {page === 'export' ? <ExportModal entries={shown} onClose={() => setPage(null)} /> : null}
    </View>
  );
};

const InsightsPage: React.FC<{ entries: CollectionEntry[]; onClose: () => void }> = (props) =>
  useMembership().can('insights') ? (
    <InsightsModal {...props} />
  ) : (
    <Page title="Insights" onClose={props.onClose}>
      <Locked feature="insights" />
    </Page>
  );

const FindCard: React.FC<{ entry: CollectionEntry; picked?: boolean; onOpen: () => void; onToggleFavorite: () => void }> = ({
  entry,
  picked,
  onOpen,
  onToggleFavorite,
}) => {
  const photo = resolvePhotoUri(entry.photoUri);
  const facts =
    findDay(entry) +
    (entry.estimatedLengthMm === null
      ? ''
      : `, ${entry.lengthSource === 'photo_scale' ? 'about ' : ''}${entry.estimatedLengthMm} mm`);
  // A screen reader reads only this label, not the text inside the card.
  const spoken = `${picked === undefined ? 'Open' : 'Pick'} ${entry.title}, ${facts}. ${speciesLine(entry)}`;
  return (
    <View style={[styles.card, picked && styles.picked]}>
      <Pressable style={styles.cardMain} onPress={onOpen} accessibilityRole="button" accessibilityLabel={spoken} accessibilityState={{ selected: Boolean(picked) }}>
        {photo ? <Image source={{ uri: photo }} style={styles.thumb} /> : <View style={styles.thumb} />}
        <View style={styles.cardText}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {entry.title}
          </Text>
          <Text style={styles.meta}>
            {facts}
          </Text>
          <Text style={[styles.meta, entry.verifiedByUser && styles.confirmed]} numberOfLines={2}>
            {speciesLine(entry)}
          </Text>
          {entry.tags?.length ? (
            <Text style={styles.meta} numberOfLines={1}>
              {entry.tags.join(', ')}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <Pressable
        onPress={onToggleFavorite}
        style={styles.star}
        accessibilityRole="button"
        accessibilityState={{ selected: Boolean(entry.favorite) }}
        accessibilityLabel={entry.favorite ? 'Remove from favorites' : 'Add to favorites'}
      >
        <Text style={[styles.starText, entry.favorite && styles.starOn]}>{entry.favorite ? '★' : '☆'}</Text>
      </Pressable>
    </View>
  );
};

const BackupPanel: React.FC<{ entries: CollectionEntry[]; onRestored: (entries: CollectionEntry[]) => void }> = ({
  entries,
  onRestored,
}) => {
  const [withLocation, setWithLocation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage('Working…');
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(error instanceof BackupError ? error.message : 'This did not work. Your finds have not been changed.');
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const r = await createBackup(entries, withLocation);
      return `Backup made with ${finds(r.finds)}.${
        r.photosMissing ? ` ${r.photosMissing} of the photos could not be read and are not in it.` : ''
      } Keep the file somewhere other than this device.`;
    });
  const restore = () =>
    run(async () => {
      const r = await restoreBackup();
      if (!r) return '';
      onRestored(r.collection);
      return `${finds(r.added)} added, ${r.alreadyHere} already here.${
        r.damaged ? ` ${r.damaged} could not be read from the file.` : ''
      }`;
    });

  return (
    <View style={styles.panel}>
      <Text style={styles.panelText}>
        A backup is one file with your finds and photos. If you lose this device without one, your finds are gone.
      </Text>
      <View style={styles.switchRow}>
        <Text style={styles.panelText}>Include exact locations</Text>
        <Switch value={withLocation} onValueChange={setWithLocation} accessibilityLabel="Include exact locations" />
      </View>
      <Text style={styles.meta}>Leave this off if anyone else might see the file. When it is on, protected places are included too, so nothing is lost when you restore.</Text>
      <View style={styles.row}>
        <Button label="Make a backup" kind="primary" disabled={busy || entries.length === 0} onPress={() => void save()} />
        <Button label="Restore a backup" disabled={busy} onPress={() => void restore()} />
      </View>
      {message ? (
        <Text style={styles.panelText} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
    </View>
  );
};

const C = COASTAL_THEME.colors;
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.abyss },
  list: { ...COASTAL_THEME.column, padding: 14, gap: 10, paddingBottom: 28 },
  header: { gap: 12, marginBottom: 4 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: C.textPrimary, fontSize: 22, fontWeight: '800' },
  stats: { color: C.sand, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  empty: { alignItems: 'center', padding: 28, gap: 8 },
  emptyTitle: { color: C.textPrimary, fontSize: 18, fontWeight: '700' },
  emptyBody: { color: C.sand, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  card: { flexDirection: 'row', backgroundColor: C.slate, borderRadius: 14, borderWidth: 1, borderColor: C.border },
  picked: { borderColor: C.seafoam, borderWidth: 2 },
  cardMain: { flex: 1, flexDirection: 'row', gap: 12, padding: 10 },
  thumb: { width: 84, height: 84, borderRadius: 10, backgroundColor: C.tidepool },
  cardText: { flex: 1, gap: 2, justifyContent: 'center' },
  cardTitle: { color: C.textPrimary, fontSize: 16, fontWeight: '700' },
  meta: { color: C.textSecondary, fontSize: 14, lineHeight: 19 },
  confirmed: { color: C.seafoam },
  star: { width: 52, alignItems: 'center', justifyContent: 'center' },
  starText: { color: C.textSecondary, fontSize: 26 },
  starOn: { color: C.amber },
  panel: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: C.slate, borderWidth: 1, borderColor: C.border },
  panelText: { color: C.textPrimary, fontSize: 15, lineHeight: 21, flexShrink: 1 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
});
