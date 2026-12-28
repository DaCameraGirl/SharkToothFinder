import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Locked } from '@/components/Locked';
import { Page, pageText } from '@/components/Page';
import { Button, Chip, Field } from '@/components/ui';
import { PlaceChoice, sharedPlace, toCsv, toJson } from '@/services/exportData';
import { useMembership } from '@/services/membership';
import { reportPhoto } from '@/services/photoStore';
import { buildReport, reportPhotos } from '@/services/report';
import { savePdf, saveTextFile } from '@/services/shareFiles';
import { TooSlowError } from '@/services/timeLimit';
import { CollectionEntry } from '@/types/domain';

const NAME_KEY = '@sharktoothfinder/collector_name';
/** A phone builds the whole PDF in memory. */
const MOST_IN_PDF = 150;
const PLACES: Array<[PlaceChoice, string]> = [
  ['none', 'Leave places out'],
  ['rough', 'Rounded to about 1 km'],
  ['exact', 'Exact places'],
];

/** Saves finds as a table or data file, which everyone can do, or as a PDF report. */
export const ExportModal: React.FC<{ entries: CollectionEntry[]; onClose: () => void }> = ({ entries, onClose }) => {
  const { can } = useMembership();
  const [places, setPlaces] = useState<PlaceChoice>('none');
  const [title, setTitle] = useState(entries.length === 1 ? entries[0]!.title : 'My shark tooth collection');
  const [collector, setCollector] = useState('');
  const [notes, setNotes] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => void AsyncStorage.getItem(NAME_KEY).then((n) => n && setCollector(n), () => undefined), []);

  const hidden = places === 'none' ? 0 : entries.filter((e) => e.location && !sharedPlace(e, places)).length;
  const day = new Date().toISOString().slice(0, 10);
  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setMessage('Working…');
    try {
      setMessage(await action());
    } catch (e) {
      setMessage(
        e instanceof TooSlowError
          ? 'The PDF took too long, so it was stopped. Your finds have not been changed. Close the app completely, open it and try again.'
          : 'This did not work. Your finds have not been changed. Try again with fewer finds.',
      );
    } finally {
      setBusy(false);
    }
  };
  const table = () => run(async () => (await saveTextFile(`shark-teeth-${day}.csv`, 'text/csv', toCsv(entries, places)), 'The table is ready.'));
  const data = () => run(async () => (await saveTextFile(`shark-teeth-${day}.json`, 'application/json', toJson(entries, places, new Date().toISOString())), 'The data file is ready.'));
  const pdf = () =>
    run(async () => {
      void AsyncStorage.setItem(NAME_KEY, collector.trim()).catch(() => undefined);
      const photos = new Map<string, string>();
      let unread = 0;
      const chosen = reportPhotos(entries);
      for (const p of chosen.photos) {
        const small = await reportPhoto(p.uri).catch(() => null);
        if (small) photos.set(p.key, small);
        else unread++;
      }
      const html = buildReport(entries, photos, { title: title.trim() || 'My shark tooth collection', collector: collector.trim(), places, includeNotes: notes, nowIso: new Date().toISOString() });
      await savePdf(`shark-tooth-report-${day}`, html);
      return `The report is ready.${chosen.firstOnly ? ' It has only the first photo of each find, because there are many. Filter My finds first to get them all.' : ''}${unread ? ` ${unread} of the photos could not be read and are not in it.` : ''}`;
    });

  return (
    <Page title="Report and export" onClose={onClose}>
      <Text style={pageText.body}>{entries.length === 1 ? 'One find' : `${entries.length} finds`}. The files go only where you send them.</Text>
      <View style={pageText.row}>
        {PLACES.map(([key, label]) => (
          <Chip key={key} label={label} selected={places === key} onPress={() => setPlaces(key)} />
        ))}
      </View>
      {hidden ? <Text style={pageText.body}>{hidden === 1 ? 'One protected place stays' : `${hidden} protected places stay`} out of the file.</Text> : null}
      {places === 'exact' ? <Text style={pageText.small}>Anyone who gets this file can go to these places.</Text> : null}

      <Text style={pageText.heading}>PDF report</Text>
      {can('reports') ? (
        <>
          <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
          <Field label="Collector" value={collector} onChangeText={setCollector} maxLength={120} hint="Printed at the top. Leave it empty to stay anonymous." />
          <View style={[pageText.row, { alignItems: 'center' }]}>
            <Switch value={notes} onValueChange={setNotes} accessibilityLabel="Include notes" />
            <Text style={pageText.body}>Include notes</Text>
          </View>
          {entries.length > MOST_IN_PDF ? (
            <Text style={pageText.body}>A report holds up to {MOST_IN_PDF} finds. Search or filter My finds first, then open this again.</Text>
          ) : (
            <Button label="Make the PDF" kind="primary" disabled={busy || entries.length === 0} onPress={() => void pdf()} />
          )}
        </>
      ) : (
        <Locked feature="reports" />
      )}

      <Text style={pageText.heading}>Files for other programs</Text>
      <Text style={pageText.small}>These contain your notes. Photos are in a backup, not here.</Text>
      <View style={pageText.row}>
        <Button label="Save a table (CSV)" disabled={busy || entries.length === 0} onPress={() => void table()} />
        <Button label="Save all data (JSON)" disabled={busy || entries.length === 0} onPress={() => void data()} />
      </View>
      {message ? (
        <Text style={pageText.body} accessibilityLiveRegion="polite">
          {message}
        </Text>
      ) : null}
    </Page>
  );
};
