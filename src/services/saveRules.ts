import { FEATURE_TEXT } from '@/data/plans';
import { Feature, MembershipError } from '@/services/entitlement';
import { CollectionEntry, SpecimenRecord } from '@/types/domain';

const isEmpty = (v: unknown) => v === undefined || v === false || (Array.isArray(v) && v.length === 0);

/** Only what is filled in: the editor drops a record without content. Protecting a place is about privacy, so it is never paid for. */
const recordOf = (s: SpecimenRecord | undefined) =>
  JSON.stringify(Object.entries(s ?? {}).filter(([key, value]) => key !== 'placeProtected' && !isEmpty(value)));

/** The paid tools behind a change to a find. Its name, notes, date, tags, species, typed length and place are always free to change. */
export function toolsUsed(before: CollectionEntry | null, after: CollectionEntry): Feature[] {
  if (!before) return ['saveNew'];
  const used: Feature[] = [];
  if (recordOf(before.specimen) !== recordOf(after.specimen)) used.push('records');
  const measured = after.lengthSource === 'photo_scale' && (before.lengthSource !== 'photo_scale' || before.estimatedLengthMm !== after.estimatedLengthMm);
  if (measured) used.push('measure');
  return used;
}

/** The last check before anything is stored, whatever the screens showed. Null when the change may be saved. */
export function refusal(before: CollectionEntry | null, after: CollectionEntry, can: (feature: Feature) => boolean): MembershipError | null {
  const missing = toolsUsed(before, after).find((f) => !can(f));
  return missing ? new MembershipError(`${FEATURE_TEXT[missing].title}. This was not saved. Your earlier finds have not been changed.`) : null;
}
