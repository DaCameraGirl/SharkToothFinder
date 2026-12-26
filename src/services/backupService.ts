import { BackupReader, headerLine, recordLine } from '@/services/backupFormat';
import { readBackupFile, saveBackupFile } from '@/services/backupFiles';
import { addMissingEntries, loadCollection } from '@/services/collectionStore';
import { readPhotoBase64, writePhotoBase64 } from '@/services/photoStore';
import { CollectionEntry } from '@/types/domain';

export interface BackupResult {
  finds: number;
  /** Finds that should have had a photo but it could not be read. */
  photosMissing: number;
}

export async function createBackup(entries: CollectionEntry[], includeLocation: boolean): Promise<BackupResult> {
  const now = new Date().toISOString();
  const result: BackupResult = { finds: entries.length, photosMissing: 0 };
  async function* lines() {
    yield headerLine(entries.length, now);
    for (const entry of entries) {
      const photo = await readPhotoBase64(entry.photoUri).catch(() => null);
      if (entry.photoUri && !photo) result.photosMissing++;
      yield recordLine(entry, photo, includeLocation);
    }
  }
  await saveBackupFile(`shark-tooth-finds-${now.slice(0, 10)}.stfbackup`, lines());
  return result;
}

export interface RestoreResult {
  collection: CollectionEntry[];
  added: number;
  alreadyHere: number;
  damaged: number;
}

/** Adds finds from a backup. Finds already on this device are never changed. */
export async function restoreBackup(): Promise<RestoreResult | null> {
  const have = new Set((await loadCollection()).map((e) => e.id));
  const reader = new BackupReader();
  const incoming: CollectionEntry[] = [];
  let alreadyHere = 0;
  const picked = await readBackupFile(async (chunk) => {
    for (const { entry, photo } of reader.push(chunk)) {
      if (have.has(entry.id)) {
        alreadyHere++;
        continue;
      }
      have.add(entry.id);
      incoming.push({ ...entry, photoUri: photo ? await writePhotoBase64(entry.id, photo) : null });
    }
  });
  if (!picked) return null;
  const missing = reader.finish();
  return {
    collection: await addMissingEntries(incoming),
    added: incoming.length,
    alreadyHere,
    damaged: reader.skipped + missing,
  };
}
