/**
 * The reference library. Every fact names its source, and a fact without one is left null and shown
 * as "No sourced figure". The full list of sources and what was taken from each is in docs/FOSSIL_SOURCES.md.
 */

export const SOURCES = {
  key: { title: 'Key to the Common Genera of Neogene Fossil Shark Teeth, Florida Museum', url: 'https://www.floridamuseum.ufl.edu/discover-fish/sharks/fossil/shark-tooth-id-guide' },
  terms: { title: 'Tooth Morphology and Glossary, Florida Museum', url: 'https://www.floridamuseum.ufl.edu/discover-fish/sharks/fossil/shark-teeth' },
  hastalis: { title: 'Carcharodon hastalis, Florida Museum', url: 'https://www.floridamuseum.ufl.edu/florida-vertebrate-fossils/species/carcharodon-hastalis/' },
  venice: { title: 'Maisch and others 2025, Sharks and rays from Venice, Florida, Palaeontologia Electronica', url: 'https://doi.org/10.26879/1529' },
  review: { title: 'Höltke and others 2024, Review of Neogene sharks, Diversity 16(3), 147', url: 'https://doi.org/10.3390/d16030147' },
  nhm: { title: 'Megalodon, Natural History Museum, London', url: 'https://www.nhm.ac.uk/discover/megalodon--the-truth-about-the-largest-shark-that-ever-lived.html' },
  society: { title: 'Fossil Shark Teeth, The Paleontological Society', url: 'https://www.paleosoc.org/assets/docs/Fossil_Shark_Teeth.pdf' },
} as const;
export type SourceKey = keyof typeof SOURCES;

/** What a person can see on a tooth. `unsure` is always allowed and never counts against anything. */
export const CHARACTERS = {
  edge: {
    question: 'How do the cutting edges feel and look?',
    options: { smooth: 'Smooth', shoulder: 'Smooth, rough only low beside the root', fine: 'Fine, even saw teeth', coarse: 'Large or uneven saw teeth' },
  },
  points: {
    question: 'Are there extra points beside the main one?',
    options: { none: 'None', side: 'One or two small ones on each side', comb: 'A row that gets smaller to one side', fan: 'Several small ones on both sides' },
  },
  shape: {
    question: 'What is the overall shape?',
    options: { broad: 'Broad triangle', narrow: 'Narrow, like a spike', twisted: 'Narrow with a twist or S-curve' },
  },
  lean: { question: 'Does the main point lean?', options: { straight: 'Mostly straight up', leaning: 'Clearly leans to one side' } },
  notch: { question: 'Is there a sharp corner cut into one edge?', options: { yes: 'Yes, below the main point', no: 'No' } },
  band: { question: 'On the back, is there a darker band between crown and root?', options: { yes: 'Yes, shaped like a wide V', no: 'No' } },
  groove: { question: 'On the back of the root, is there a groove down the middle?', options: { yes: 'Yes', no: 'No, or barely' } },
  thickness: { question: 'Seen from the side, how thick is it?', options: { flat: 'Thin and flat', thick: 'Thick and heavy' } },
} as const;
export type Character = keyof typeof CHARACTERS;
export type Answer = string;

export interface ToothForm {
  name: string;
  /** Answers that fit this form. A character that sources do not settle is left out. */
  traits: Partial<Record<Character, readonly Answer[]>>;
}

interface Fact {
  text: string;
  source: SourceKey;
}

export interface ToothType {
  id: string;
  name: string;
  scientific: string;
  summary: string;
  features: Fact[];
  forms: ToothForm[];
  size: Fact | null;
  /** Largest height that the sources give, for a plausibility check only. */
  largestMm: number | null;
  period: Fact | null;
  places: Fact | null;
  confusedWith: Array<{ typeId: string; how: string; source: SourceKey }>;
  drawing: ToothOutline;
}

/** Instructions for the original diagrams in ToothDrawing.tsx. */
export interface ToothOutline {
  crownWidth: number;
  crownHeight: number;
  /** Sideways shift of the tip, in the same units. */
  lean: number;
  /** 0 is a straight-sided triangle, 1 pinches the crown into a spike. */
  pinch: number;
  edge: 'smooth' | 'shoulder' | 'fine' | 'coarse';
  cusplets: 'none' | 'side' | 'comb' | 'fan';
  notch: boolean;
  band: boolean;
  groove: boolean;
  rootHeight: number;
  rootSpread: number;
  rootArch: number;
}

const outline = (o: Partial<ToothOutline>): ToothOutline => ({
  crownWidth: 60, crownHeight: 62, lean: 0, pinch: 0.15, edge: 'smooth', cusplets: 'none', notch: false, band: false, groove: false,
  rootHeight: 26, rootSpread: 6, rootArch: 14, ...o,
});

export const TOOTH_TYPES: readonly ToothType[] = [
  {
    id: 'carcharodon_megalodon',
    name: 'Megalodon',
    scientific: 'Otodus megalodon',
    summary: 'Large, heavy and triangular, with even saw teeth along both edges.',
    features: [
      { text: 'Both edges have regular, fine saw teeth, and there are no side points.', source: 'venice' },
      { text: 'Upper front teeth are broad triangles. Lower front teeth are slimmer and more pointed.', source: 'venice' },
      { text: 'A band of exposed dentine called the bourlette lies above the root.', source: 'hastalis' },
      { text: 'The back of the root has no groove.', source: 'venice' },
    ],
    forms: [
      { name: 'Upper tooth', traits: { edge: ['fine', 'coarse'], points: ['none'], shape: ['broad'], band: ['yes'], groove: ['no'], thickness: ['thick'], notch: ['no'] } },
      { name: 'Lower front tooth', traits: { edge: ['fine', 'coarse'], points: ['none'], shape: ['narrow', 'broad'], lean: ['straight'], band: ['yes'], groove: ['no'], thickness: ['thick'], notch: ['no'] } },
    ],
    size: { text: 'Up to about 18 cm long. Smaller ones, under 5 cm, come from young sharks.', source: 'nhm' },
    largestMm: 180,
    period: { text: 'About 23 to 3.6 million years ago, in the Miocene and early Pliocene.', source: 'nhm' },
    places: { text: 'Every continent except Antarctica. In the United States mainly North Carolina, South Carolina and Florida.', source: 'nhm' },
    confusedWith: [
      { typeId: 'carcharodon_carcharias', how: 'A great white tooth is thinner and flatter, and its saw teeth are coarse and uneven.', source: 'venice' },
      { typeId: 'isurus_hastalis', how: 'Its edges are smooth and it has no bourlette.', source: 'hastalis' },
    ],
    drawing: outline({ crownWidth: 74, crownHeight: 66, edge: 'fine', band: true, rootHeight: 30, rootSpread: 4, rootArch: 16, pinch: 0.02 }),
  },
  {
    id: 'carcharodon_carcharias',
    name: 'Great white',
    scientific: 'Carcharodon carcharias',
    summary: 'A flat, blade-like triangle with coarse, uneven saw teeth.',
    features: [
      { text: 'The blade is thin and nearly flat on both sides, with irregular, coarse saw teeth.', source: 'venice' },
      { text: 'The root is thin and close to rectangular.', source: 'venice' },
      { text: 'Teeth in the Florida Museum key are taller than 2.5 cm, with coarse saw teeth and no side points.', source: 'key' },
    ],
    forms: [{ name: 'Upper tooth', traits: { edge: ['coarse'], points: ['none'], shape: ['broad'], band: ['no'], thickness: ['flat'], notch: ['no'] } }],
    size: { text: 'Usually about 5 cm long.', source: 'nhm' },
    largestMm: null,
    period: { text: 'From the Miocene or early Pliocene until today.', source: 'review' },
    places: { text: 'Worldwide, in deposits from shallow seas.', source: 'review' },
    confusedWith: [
      { typeId: 'carcharodon_megalodon', how: 'Megalodon is thicker, with finer and more even saw teeth and a band above the root.', source: 'venice' },
      { typeId: 'isurus_hastalis', how: 'Similar in size and shape, but without saw teeth. Worn saw teeth make them hard to separate.', source: 'venice' },
    ],
    drawing: outline({ crownWidth: 68, crownHeight: 64, edge: 'coarse', rootHeight: 20, rootSpread: 2, rootArch: 7, pinch: 0.02 }),
  },
  {
    id: 'isurus_hastalis',
    name: 'Broad-toothed mako',
    scientific: 'Carcharodon hastalis, also called Cosmopolitodus hastalis',
    summary: 'A triangle like a great white, with smooth edges.',
    features: [
      { text: 'Upper teeth are broad triangles with smooth edges.', source: 'hastalis' },
      { text: 'Lower teeth are narrower, with a deeper notch between the root lobes.', source: 'hastalis' },
      { text: 'Young sharks may have one very small point on each shoulder.', source: 'hastalis' },
    ],
    forms: [
      { name: 'Upper tooth', traits: { edge: ['smooth'], points: ['none'], shape: ['broad'], band: ['no'], thickness: ['flat'], notch: ['no'] } },
      { name: 'Lower tooth', traits: { edge: ['smooth'], points: ['none'], shape: ['narrow'], lean: ['straight'], band: ['no'], thickness: ['thick'], notch: ['no'] } },
    ],
    size: { text: 'Usually 2.5 to 7.5 cm high.', source: 'hastalis' },
    largestMm: 81,
    period: { text: 'About 20 to 3 million years ago in Florida. Reported up to the Pleistocene elsewhere.', source: 'hastalis' },
    places: { text: 'Worldwide in warm and temperate seas, and across most of Florida.', source: 'hastalis' },
    confusedWith: [
      { typeId: 'carcharodon_carcharias', how: 'Great white teeth have saw teeth. Look closely with a lens, because wear can remove them.', source: 'venice' },
      { typeId: 'isurus_oxyrinchus', how: 'The shortfin mako has narrower, more curved crowns and longer root lobes.', source: 'hastalis' },
      { typeId: 'parotodus_benedenii', how: 'That tooth is thick with a strong hook and a very heavy root.', source: 'venice' },
    ],
    drawing: outline({ crownWidth: 66, crownHeight: 66, lean: 3, rootHeight: 22, rootSpread: 3, rootArch: 9, pinch: 0.03 }),
  },
  {
    id: 'isurus_oxyrinchus',
    name: 'Shortfin mako',
    scientific: 'Isurus oxyrinchus',
    summary: 'A slim, smooth, curved spike without side points.',
    features: [
      { text: 'Front teeth are narrow and curve inward, with smooth faces.', source: 'venice' },
      { text: 'There are no side points and no saw teeth.', source: 'venice' },
      { text: 'The root has no groove, or only a beginning of one.', source: 'key' },
    ],
    forms: [{ name: 'Front tooth', traits: { edge: ['smooth'], points: ['none'], shape: ['narrow', 'twisted'], band: ['no'], groove: ['no'], notch: ['no'] } }],
    size: { text: 'A front tooth from Venice, Florida is 26 mm high.', source: 'venice' },
    largestMm: null,
    period: { text: 'Reported since the Oligocene. Whether the oldest ones are the living species is not settled.', source: 'review' },
    places: { text: 'United States, Europe, Japan, Chile and Africa.', source: 'review' },
    confusedWith: [
      { typeId: 'carcharias_taurus', how: 'Sand tiger teeth have small side points and a groove in the root. The side points often break off.', source: 'venice' },
      { typeId: 'isurus_hastalis', how: 'That tooth is a broader triangle.', source: 'venice' },
    ],
    drawing: outline({ crownWidth: 36, crownHeight: 74, lean: 5, pinch: 0.4, rootHeight: 28, rootSpread: 9, rootArch: 20 }),
  },
  {
    id: 'parotodus_benedenii',
    name: 'Giant false mako',
    scientific: 'Parotodus benedenii',
    summary: 'Thick, smooth and hooked, on a very heavy root. Rare.',
    features: [
      { text: 'Thick teeth with smooth edges and a clear hook to one side.', source: 'venice' },
      { text: 'The root is very heavy with rounded lobes and has no groove.', source: 'venice' },
    ],
    forms: [{ name: 'Side tooth', traits: { edge: ['smooth'], points: ['none'], lean: ['leaning'], band: ['no'], groove: ['no'], thickness: ['thick'], notch: ['no'] } }],
    size: { text: 'Up to 6 cm high.', source: 'review' },
    largestMm: 60,
    period: { text: 'Early Oligocene to early Pliocene.', source: 'review' },
    places: { text: 'Europe, Africa, the Azores and the United States. Rare everywhere.', source: 'review' },
    confusedWith: [{ typeId: 'isurus_hastalis', how: 'That tooth is flatter and more blade-like.', source: 'venice' }],
    drawing: outline({ crownWidth: 54, crownHeight: 56, lean: 18, rootHeight: 38, rootSpread: 9, rootArch: 18, pinch: 0.1 }),
  },
  {
    id: 'carcharias_taurus',
    name: 'Sand tiger',
    scientific: 'Carcharias taurus and close relatives',
    summary: 'A slender spike with one or two tiny points on each side.',
    features: [
      { text: 'A slim, upright main point with one or two pairs of small side points.', source: 'venice' },
      { text: 'The root lobes are spread wide, with a groove on a bulge at the back.', source: 'venice' },
      { text: 'The back of the crown can have faint lengthwise lines.', source: 'venice' },
    ],
    forms: [{ name: 'Front tooth', traits: { edge: ['smooth'], points: ['side'], shape: ['narrow', 'twisted'], lean: ['straight'], band: ['no'], groove: ['yes'], notch: ['no'] } }],
    size: { text: 'The largest from Venice, Florida is 35 mm high.', source: 'venice' },
    largestMm: null,
    period: { text: 'Similar teeth are common in Oligocene and Miocene deposits. Which fossils belong to the living species is not settled.', source: 'review' },
    places: { text: 'Europe, North America and Central Asia, counting its close relatives.', source: 'review' },
    confusedWith: [
      { typeId: 'isurus_oxyrinchus', how: 'Mako teeth never have side points. If the shoulders are chipped, look for the groove in the root.', source: 'venice' },
      { typeId: 'negaprion_brevirostris', how: 'Lemon shark teeth have shoulders instead of side points, sometimes faintly rough.', source: 'venice' },
    ],
    drawing: outline({ crownWidth: 26, crownHeight: 78, pinch: 0.45, cusplets: 'side', groove: true, rootHeight: 32, rootSpread: 18, rootArch: 26 }),
  },
  {
    id: 'hemipristis_serra',
    name: 'Snaggletooth',
    scientific: 'Hemipristis serra',
    summary: 'Upper teeth lean and have very large saw teeth that stop just short of the tip.',
    features: [
      { text: 'Upper teeth are triangular and lean to one side. The saw teeth are coarse, largest on the outer edge, and stop just below the tip.', source: 'venice' },
      { text: 'Lower front teeth are long, narrow and curved, with a much thicker root.', source: 'venice' },
      { text: 'Lower front teeth can have small side points well above the root.', source: 'key' },
      { text: 'The bulge at the back of the root has a groove.', source: 'key' },
    ],
    forms: [
      { name: 'Upper tooth', traits: { edge: ['coarse'], points: ['none'], shape: ['broad'], lean: ['leaning'], band: ['no'], groove: ['yes'], notch: ['no'] } },
      { name: 'Lower front tooth', traits: { edge: ['smooth', 'shoulder'], points: ['none', 'side'], shape: ['narrow', 'twisted'], lean: ['straight'], band: ['no'], groove: ['yes'], thickness: ['thick'], notch: ['no'] } },
    ],
    size: { text: 'The largest upper tooth from Venice, Florida is 37 mm high.', source: 'venice' },
    largestMm: null,
    period: { text: 'Late Oligocene to Pleistocene.', source: 'review' },
    places: { text: 'Warm parts of the Atlantic, Caribbean, Mediterranean, Indian and Pacific oceans.', source: 'review' },
    confusedWith: [{ typeId: 'galeocerdo_cuvier', how: 'Tiger shark teeth have a sharp corner in the outer edge, and their saw teeth get smaller toward the tip.', source: 'venice' }],
    drawing: outline({ crownWidth: 62, crownHeight: 62, lean: 14, edge: 'coarse', groove: true, rootHeight: 28, rootSpread: 3, rootArch: 14, pinch: 0.02 }),
  },
  {
    id: 'galeocerdo_cuvier',
    name: 'Tiger shark',
    scientific: 'Galeocerdo, several species',
    summary: 'Wide and leaning, with a sharp corner cut into the outer edge.',
    features: [
      { text: 'The main point leans outward, and a distinct notch separates it from a shoulder with coarse saw teeth.', source: 'venice' },
      { text: 'The larger saw teeth carry smaller ones on them, and they shrink toward the tip.', source: 'venice' },
      { text: 'The lower edge of the root is strongly arched, and its groove is weak or missing.', source: 'key' },
    ],
    forms: [{ name: 'Any position', traits: { edge: ['coarse', 'fine'], points: ['none'], shape: ['broad'], lean: ['leaning'], band: ['no'], groove: ['no'], notch: ['yes'] } }],
    size: { text: 'The largest from Venice, Florida are 18 to 23 mm high, depending on the species. They are often wider than high.', source: 'venice' },
    largestMm: null,
    period: { text: 'Older species from the Oligocene to the late Miocene. The living species since the Miocene.', source: 'review' },
    places: { text: 'Worldwide in shallow seas.', source: 'review' },
    confusedWith: [
      { typeId: 'hemipristis_serra', how: 'Snaggletooth saw teeth get larger toward the tip, and there is no sharp corner in the edge.', source: 'venice' },
      { typeId: 'physogaleus_contortus', how: 'That tooth has a slim, twisted point and only fine saw teeth.', source: 'venice' },
    ],
    drawing: outline({ crownWidth: 74, crownHeight: 48, lean: 20, edge: 'coarse', notch: true, rootHeight: 24, rootSpread: 3, rootArch: 14, pinch: 0.05 }),
  },
  {
    id: 'physogaleus_contortus',
    name: 'Twisted tiger',
    scientific: 'Physogaleus contortus, formerly Galeocerdo contortus',
    summary: 'A slim, twisted point on a wide base with fine saw teeth.',
    features: [
      { text: 'The point is long and S-curved, with fine saw teeth along the edges and shoulder.', source: 'venice' },
      { text: 'The notch in the outer edge is weak.', source: 'venice' },
      { text: 'The root is heavy, with a groove on a strong bulge.', source: 'venice' },
    ],
    forms: [{ name: 'Any position', traits: { edge: ['fine', 'shoulder'], points: ['none'], shape: ['twisted'], lean: ['leaning'], band: ['no'], groove: ['yes'] } }],
    size: { text: 'The largest from Venice, Florida is 17 mm high.', source: 'venice' },
    largestMm: null,
    period: { text: 'Early and middle Miocene, and found in late Miocene to early Pliocene layers off Venice, Florida.', source: 'review' },
    places: { text: 'Maryland, Virginia, North Carolina, Cuba, Panama, Peru, Germany and Hungary.', source: 'review' },
    confusedWith: [{ typeId: 'galeocerdo_cuvier', how: 'Tiger shark teeth are broader with coarse saw teeth. Narrow tiger teeth have often been taken for this one.', source: 'venice' }],
    drawing: outline({ crownWidth: 50, crownHeight: 58, lean: 15, pinch: 0.45, edge: 'fine', notch: true, groove: true, rootHeight: 28, rootSpread: 8, rootArch: 14 }),
  },
  {
    id: 'carcharhinus_leucas',
    name: 'Bull, dusky and other requiem sharks',
    scientific: 'Carcharhinus, many species',
    summary: 'The large group behind many small triangular teeth. Species are hard to separate.',
    features: [
      { text: 'Upper teeth are triangles with saw teeth, often coarser near the base, and a groove in the root.', source: 'venice' },
      { text: 'Lower teeth are narrow and nearly even on both sides, with a groove that notches the root.', source: 'key' },
      { text: 'Bull and dusky shark teeth are very similar and frequently confused, even by specialists.', source: 'venice' },
    ],
    forms: [
      { name: 'Upper tooth', traits: { edge: ['fine', 'coarse'], points: ['none'], shape: ['broad'], band: ['no'], groove: ['yes'], thickness: ['flat'] } },
      { name: 'Lower tooth', traits: { edge: ['smooth', 'shoulder', 'fine'], points: ['none'], shape: ['narrow'], lean: ['straight'], band: ['no'], groove: ['yes'] } },
    ],
    size: { text: 'The largest bull shark tooth from Venice, Florida is 21 mm high, and the largest dusky 19 mm. Most species are smaller.', source: 'venice' },
    largestMm: null,
    period: { text: 'Early Miocene until today.', source: 'review' },
    places: { text: 'Florida, North Carolina, the Caribbean, South America, Europe, Egypt and India, depending on the species.', source: 'review' },
    confusedWith: [
      { typeId: 'negaprion_brevirostris', how: 'Lemon shark teeth have smooth points, and their root groove is shallow or missing.', source: 'key' },
      { typeId: 'galeocerdo_cuvier', how: 'Tiger shark teeth have a deep corner in the outer edge and hardly any groove.', source: 'key' },
    ],
    drawing: outline({ crownWidth: 60, crownHeight: 52, lean: 5, edge: 'fine', groove: true, rootHeight: 20, rootSpread: 8, rootArch: 10, pinch: 0.2 }),
  },
  {
    id: 'negaprion_brevirostris',
    name: 'Lemon shark',
    scientific: 'Negaprion brevirostris',
    summary: 'A smooth, upright point on a root much wider than the crown.',
    features: [
      { text: 'The point is upright with smooth edges, on shoulders that can be faintly rough.', source: 'venice' },
      { text: 'The root is much wider than the base of the crown.', source: 'hastalis' },
      { text: 'The groove across the root is shallow or missing.', source: 'key' },
    ],
    forms: [{ name: 'Any position', traits: { edge: ['smooth', 'shoulder'], points: ['none'], shape: ['narrow'], lean: ['straight'], band: ['no'], groove: ['no'] } }],
    size: { text: 'Most are 13 to 25 mm high, and the largest about 38 mm.', source: 'hastalis' },
    largestMm: 38,
    period: { text: 'Early Miocene until today.', source: 'review' },
    places: { text: 'Florida, North Carolina, Cuba, Panama, Venezuela, Ecuador and Peru.', source: 'review' },
    confusedWith: [
      { typeId: 'carcharhinus_leucas', how: 'Lower teeth of requiem sharks have a deep groove that cuts the root.', source: 'key' },
      { typeId: 'carcharias_taurus', how: 'Sand tiger teeth have side points and long, spread root lobes.', source: 'venice' },
    ],
    drawing: outline({ crownWidth: 34, crownHeight: 56, pinch: 0.3, edge: 'shoulder', rootHeight: 16, rootSpread: 22, rootArch: 5 }),
  },
  {
    id: 'notorynchus',
    name: 'Cow shark',
    scientific: 'Notorynchus and Hexanchus',
    summary: 'A comb: a row of points that gets smaller to one side.',
    features: [
      { text: 'Several points in a row, shrinking evenly to one side, with saw teeth on the front edge of the first.', source: 'key' },
      { text: 'Notorynchus has three or four following points, Hexanchus seven to ten.', source: 'key' },
    ],
    forms: [{ name: 'Lower side tooth', traits: { edge: ['fine', 'coarse'], points: ['comb'], lean: ['leaning'], band: ['no'] } }],
    size: null,
    largestMm: null,
    period: { text: 'Teeth like those of the living sevengill shark occur from the late Oligocene to the late Miocene.', source: 'review' },
    places: { text: 'Florida, Maryland, Virginia, North Carolina, Europe, Japan and Australia.', source: 'review' },
    confusedWith: [],
    drawing: outline({ crownWidth: 88, crownHeight: 42, cusplets: 'comb', lean: 14, rootHeight: 30, rootSpread: 0, rootArch: 0 }),
  },
  {
    id: 'ginglymostoma_cirratum',
    name: 'Nurse shark',
    scientific: 'Ginglymostoma cirratum',
    summary: 'Tiny and sturdy, with a small middle point and several on each side.',
    features: [
      { text: 'A small middle point with about three smaller ones on both sides.', source: 'venice' },
      { text: 'The bottom of the root is flat, with a hole in a furrow.', source: 'venice' },
    ],
    forms: [{ name: 'Any position', traits: { points: ['fan'], lean: ['straight'], band: ['no'], thickness: ['thick'] } }],
    size: { text: 'The largest from Venice, Florida is only 4 mm high.', source: 'venice' },
    largestMm: null,
    period: { text: 'Found in late Miocene to early Pliocene layers off Venice, Florida. The species lives today.', source: 'venice' },
    places: { text: 'Venice, Florida.', source: 'venice' },
    confusedWith: [],
    drawing: outline({ crownWidth: 76, crownHeight: 44, cusplets: 'fan', rootHeight: 22, rootSpread: 0, rootArch: 4 }),
  },
];

export const toothType = (id: string | null) => TOOTH_TYPES.find((t) => t.id === id) ?? null;

export const TOOTH_PARTS: ReadonlyArray<{ term: string; meaning: string }> = [
  { term: 'Crown', meaning: 'The smooth, glossy part that stood out of the jaw.' },
  { term: 'Root', meaning: 'The duller, rougher part that sat in the gum. It usually has two lobes.' },
  { term: 'Saw teeth (serrations)', meaning: 'Tiny notches along the cutting edges, like the edge of a saw.' },
  { term: 'Side points (cusplets)', meaning: 'Small extra points beside the base of the crown.' },
  { term: 'Shoulder', meaning: 'A narrow, low extension of the crown onto the root.' },
  { term: 'Notch', meaning: 'Here, a sharp corner cut into one edge of the crown.' },
  { term: 'Bourlette', meaning: 'A band of exposed dentine above the root, seen on megalodon teeth.' },
  { term: 'Root groove', meaning: 'A furrow on the back of the root that separates its two lobes.' },
];

export const LIBRARY_LIMITS = [
  'Teeth of one shark differ by their place in the jaw, its age and its sex. A single tooth often cannot settle the species.',
  'You cannot read the age from the tooth. It comes from the layer the tooth was in, and beach teeth have usually washed out of theirs.',
  'Sizes from Venice, Florida are the largest teeth pictured in one study, not the largest that exist.',
  'Drawings are simplified diagrams made for this app. They are not pictures of real specimens.',
];
