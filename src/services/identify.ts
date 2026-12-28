import { Character, CHARACTERS, TOOTH_TYPES, ToothForm, ToothType } from '@/data/toothTypes';

/** What the person saw. Anything missing or 'unsure' counts neither for nor against a type. */
export type Observations = Partial<Record<Character, string>>;

export interface ObjectCheck {
  /** Is there a glossy crown next to a duller root? */
  crownAndRoot?: 'yes' | 'crown_only' | 'no' | 'unsure';
  /** Ribs, layers or a bowl-like curve, as in shell. */
  shellLike?: 'yes' | 'no' | 'unsure';
}

export interface Candidate {
  type: ToothType;
  form: ToothForm;
  /** Everything that was answered agrees. */
  level: 'fits' | 'possible';
  agrees: string[];
  disagrees: string[];
}

export interface Identification {
  outcome: 'possible' | 'inconclusive' | 'not_a_tooth';
  headline: string;
  explanation: string;
  candidates: Candidate[];
  /** Names of all types that are not ruled out, also when there are too many to compare. */
  stillPossible: string[];
  /** The open question that would separate the remaining types best. */
  nextQuestion: Character | null;
}

const KEYS = Object.keys(CHARACTERS) as Character[];
/** Wear and breakage remove these, so not seeing them is weak evidence. */
const CAN_WEAR_OFF: Partial<Record<Character, string>> = { edge: 'smooth', points: 'none', band: 'no', groove: 'no' };
/** Fewer answers than this cannot carry a comparison. */
export const LEAST_ANSWERS = 4;
const MOST_CANDIDATES = 3;

const answered = (o: Observations) => KEYS.filter((k) => o[k] && o[k] !== 'unsure');

const STATEMENTS: Record<Character, Record<string, string>> = {
  edge: { smooth: 'smooth edges', shoulder: 'edges rough only beside the root', fine: 'fine saw teeth', coarse: 'coarse saw teeth' },
  points: { none: 'no side points', side: 'small side points', comb: 'a row of points', fan: 'points on both sides' },
  shape: { broad: 'a broad crown', narrow: 'a narrow crown', twisted: 'a twisted crown' },
  lean: { straight: 'an upright point', leaning: 'a leaning point' },
  notch: { yes: 'a corner in one edge', no: 'no corner in the edge' },
  band: { yes: 'a band above the root', no: 'no band above the root' },
  groove: { yes: 'a groove in the root', no: 'no clear groove in the root' },
  thickness: { flat: 'a flat blade', thick: 'a thick tooth' },
};
const say = (key: Character, value: string) => STATEMENTS[key][value] ?? value;

interface Scored extends Candidate {
  conflicts: number;
}

function score(type: ToothType, form: ToothForm, seen: Observations, worn: boolean): Scored {
  const agrees: string[] = [];
  const disagrees: string[] = [];
  let conflicts = 0;
  for (const key of answered(seen)) {
    const fits = form.traits[key];
    if (!fits) continue;
    const value = seen[key]!;
    if (fits.includes(value)) {
      agrees.push(say(key, value));
      continue;
    }
    const expected = fits.map((v) => say(key, v)).join(' or ');
    const couldBeWorn = worn && CAN_WEAR_OFF[key] === value;
    disagrees.push(couldBeWorn ? `usually ${expected}, which can wear off` : `usually ${expected}, you saw ${say(key, value)}`);
    conflicts += couldBeWorn ? 0.5 : 1;
  }
  return { type, form, agrees, disagrees, conflicts, level: disagrees.length ? 'possible' : 'fits' };
}

/** The open question whose answers split the remaining forms most evenly. */
function bestQuestion(left: Candidate[], seen: Observations): Character | null {
  let best: { key: Character; worst: number } | null = null;
  for (const key of KEYS) {
    if (seen[key]) continue; // asked already, even if the answer was "not sure"
    const known = left.filter((c) => c.form.traits[key]);
    if (known.length < 2) continue;
    const worst = Math.max(...Object.keys(CHARACTERS[key].options).map((v) => left.filter((c) => c.form.traits[key]?.includes(v) ?? true).length));
    if (worst < left.length && (!best || worst < best.worst)) best = { key, worst };
  }
  return best?.key ?? null;
}

/**
 * Compares what a person saw with the library. It narrows down, it does not decide: the
 * Paleontological Society notes that single teeth cannot settle fossil shark species.
 */
export function identify(
  seen: Observations,
  object: ObjectCheck = {},
  more: { worn?: boolean; heightMm?: number | null } = {}
): Identification {
  if (object.shellLike === 'yes' && object.crownAndRoot !== 'yes') {
    return {
      outcome: 'not_a_tooth',
      headline: 'Probably not a shark tooth',
      explanation: 'Ribs, layers or a bowl-like curve without a separate root point to shell. A photo or description cannot settle it, so compare it with a tooth you are sure of.',
      candidates: [],
      stillPossible: [],
      nextQuestion: null,
    };
  }
  if (object.crownAndRoot === 'no') {
    return {
      outcome: 'inconclusive',
      headline: 'Cannot tell if this is a tooth',
      explanation: 'Without a glossy crown and a duller root it could be a stone, shell, bone or a very worn tooth. Someone at a museum or fossil club can check it in hand.',
      candidates: [],
      stillPossible: [],
      nextQuestion: null,
    };
  }

  const all = TOOTH_TYPES.map((type) =>
    type.forms.map((form) => score(type, form, seen, Boolean(more.worn))).sort((a, b) => a.conflicts - b.conflicts || b.agrees.length - a.agrees.length)[0]!
  );
  for (const c of all) {
    // A tooth can be smaller than any figure, but one well above the largest known size does not fit.
    if (more.heightMm && c.type.largestMm && more.heightMm > c.type.largestMm * 1.15) {
      c.conflicts += 1;
      c.level = 'possible';
      c.disagrees.push(`larger than the largest sourced size of ${c.type.largestMm} mm`);
    }
  }
  const count = answered(seen).length;
  const least = Math.min(...all.filter((c) => c.agrees.length >= 2).map((c) => c.conflicts));
  const left = all
    // A type with a short description must not get through because little can speak against it.
    .filter((c) => c.conflicts <= least + 0.5 && c.conflicts <= 1 && c.agrees.length >= Math.max(2, c.conflicts * 3))
    .sort((a, b) => a.conflicts - b.conflicts || b.agrees.length - a.agrees.length || a.type.name.localeCompare(b.type.name));
  const strip = ({ conflicts: _, ...c }: Scored): Candidate => c;
  const nextQuestion = bestQuestion(left, seen);

  if (count < LEAST_ANSWERS) {
    return {
      outcome: 'inconclusive',
      headline: 'Not enough to go on yet',
      explanation: `Answer at least ${LEAST_ANSWERS} questions about the tooth. Leave out what you cannot see.`,
      candidates: [],
      stillPossible: [],
      nextQuestion,
    };
  }
  if (left.length === 0) {
    return {
      outcome: 'inconclusive',
      headline: 'Nothing in the library matches',
      explanation: 'What you saw does not fit together for any type here. The tooth may be worn, broken, from a type that is not in the library, or not a shark tooth.',
      candidates: [],
      stillPossible: [],
      nextQuestion: null,
    };
  }
  if (left.length > MOST_CANDIDATES) {
    return {
      outcome: 'inconclusive',
      headline: 'Too many types still fit',
      explanation: `${left.length} types fit equally well, so none is named.${nextQuestion ? ' One more answer would help.' : ''}`,
      candidates: [],
      stillPossible: left.map((c) => c.type.name),
      nextQuestion,
    };
  }
  return {
    outcome: 'possible',
    headline: left.length === 1 ? `Compare it with ${left[0]!.type.name}` : `${left.length} types to compare`,
    explanation: 'These types fit what you saw. This is a starting point, not a confirmed identification. Only an expert with the tooth in hand can confirm one.',
    candidates: left.map(strip),
    stillPossible: left.map((c) => c.type.name),
    nextQuestion,
  };
}

/** Answers that follow from marked points. Edges, grooves and side points have to be judged by eye. */
export function observationsFromShape(m: { height: { value: number }; crownWidth: { value: number }; rootWidth: { value: number }; leanPercent: { value: number } }): Observations {
  const slimness = m.height.value / Math.max(m.crownWidth.value, m.rootWidth.value, 0.1);
  return {
    // Teeth figured in Maisch and others 2025: broad types are 0.8 to 1.6 times as high as wide, spikes about 2.3 times.
    ...(slimness >= 2 ? { shape: 'narrow' } : slimness <= 1.6 ? { shape: 'broad' } : {}),
    ...(m.leanPercent.value <= 12 ? { lean: 'straight' } : m.leanPercent.value >= 25 ? { lean: 'leaning' } : {}),
  };
}
