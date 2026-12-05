import { FossilSpeciesProfile, ScanGuidanceTip } from '@/types/domain';

export const FOSSIL_SPECIES_CATALOG: FossilSpeciesProfile[] = [
  {
    id: 'carcharodon_megalodon',
    commonName: 'Megalodon (Otodus megalodon)',
    scientificName: 'Otodus megalodon',
    epoch: 'Early Miocene – Pliocene (23–3.6 Ma)',
    typicalSizeMm: [35, 165],
    hasSerrations: 'coarse',
    crownShape: 'broad_triangular',
    rootShape: 'flared_heavy',
    description:
      'Thick, broad triangular crown with regular coarse serrations and a prominent chevron-shaped bourlette between crown and heavy root.',
    lookalikes: ['Great White (Carcharodon carcharias)', 'Chubutensis (Otodus chubutensis)'],
  },
  {
    id: 'carcharodon_carcharias',
    commonName: 'Fossil Great White',
    scientificName: 'Carcharodon carcharias',
    epoch: 'Pliocene – Recent',
    typicalSizeMm: [18, 65],
    hasSerrations: 'coarse',
    crownShape: 'broad_triangular',
    rootShape: 'bilobed_u',
    description:
      'Flatter triangular blade than megalodon, lacking a bourlette, with large irregular-to-regular serrations along both margins.',
    lookalikes: ['Megalodon', 'Bull Shark (upper)'],
  },
  {
    id: 'isurus_hastalis',
    commonName: 'Broad-Tooth Mako',
    scientificName: 'Cosmopolitodus hastalis',
    epoch: 'Miocene – Early Pliocene',
    typicalSizeMm: [20, 75],
    hasSerrations: 'none',
    crownShape: 'broad_triangular',
    rootShape: 'bilobed_u',
    description:
      'Smooth-edged, unserrated triangular blade with sharp cutting edges and a relatively flat labial face.',
    lookalikes: ['Great White (worn serrations)', 'Shortfin Mako'],
  },
  {
    id: 'carcharias_taurus',
    commonName: 'Sand Tiger Shark',
    scientificName: 'Carcharias taurus / Striatolamia',
    epoch: 'Eocene – Recent',
    typicalSizeMm: [10, 35],
    hasSerrations: 'none',
    crownShape: 'narrow_blade',
    rootShape: 'bilobed_u',
    description:
      'Slender, sigmoidal (S-curved) smooth crown often with fine striations on the lingual face and deeply arched bilobed root.',
    lookalikes: ['Lemon Shark', 'Mako (lower)'],
  },
  {
    id: 'galeocerdo_cuvier',
    commonName: 'Tiger Shark',
    scientificName: 'Galeocerdo cuvier / aduncus',
    epoch: 'Miocene – Recent',
    typicalSizeMm: [12, 32],
    hasSerrations: 'coarse',
    crownShape: 'curved_hook',
    rootShape: 'asymmetric',
    description:
      'Distinctive cockscomb-like curved crown with a deep distal notch and compound serrations.',
    lookalikes: ['Snaggletooth (Hemipristis)', 'Reqiuem/Bull Shark'],
  },
  {
    id: 'hemipristis_serra',
    commonName: 'Snaggletooth Shark',
    scientificName: 'Hemipristis serra',
    epoch: 'Miocene – Pliocene',
    typicalSizeMm: [15, 50],
    hasSerrations: 'coarse',
    crownShape: 'curved_hook',
    rootShape: 'flared_heavy',
    description:
      'Thick, curved crown with dramatic coarse serrations stopping short of a smooth apex tip and a bulbous, notched root.',
    lookalikes: ['Tiger Shark', 'Sandbar Shark'],
  },
  {
    id: 'carcharhinus_leucas',
    commonName: 'Bull / Requiem Shark',
    scientificName: 'Carcharhinus spp.',
    epoch: 'Miocene – Recent',
    typicalSizeMm: [10, 26],
    hasSerrations: 'fine',
    crownShape: 'broad_triangular',
    rootShape: 'bilobed_u',
    description:
      'Compact triangular upper teeth with fine serrations and a straight-to-gently-arched root; lower teeth are narrow and peg-like.',
    lookalikes: ['Dusky Shark', 'Silky Shark'],
  },
  {
    id: 'negaprion_brevirostris',
    commonName: 'Lemon Shark',
    scientificName: 'Negaprion brevirostris',
    epoch: 'Miocene – Recent',
    typicalSizeMm: [8, 22],
    hasSerrations: 'none',
    crownShape: 'narrow_blade',
    rootShape: 'narrow_peg',
    description:
      'T-shaped silhouette: narrow smooth vertical crown sitting perpendicular to a straight, horizontal root.',
    lookalikes: ['Sand Tiger (worn)', 'Lower Bull Shark'],
  },
];

export const BEACH_SCAN_GUIDANCE: ScanGuidanceTip[] = [
  {
    id: 'surface_only',
    title: 'Surface-Only Optical Scanning',
    detail:
      'Smartphone cameras cannot penetrate sand. Scan exposed shell hash, wet swash lines, and eroded gravel where teeth sit on the surface or partially emerge.',
    priority: 'safety',
  },
  {
    id: 'distance_angle',
    title: 'Hold 15–30 cm Above Shell Hash',
    detail:
      'Keep the camera parallel to the beach surface at 15–30 cm height so small 6–15 mm crowns retain clear apex and serration geometry.',
    priority: 'technique',
  },
  {
    id: 'glare_control',
    title: 'Tilt Slightly Against Sun Glare',
    detail:
      'Wet shell beds reflect harsh specular highlights. Enable Glare Reduction or angle your shadow over the scan zone for higher enamel contrast.',
    priority: 'lighting',
  },
  {
    id: 'swash_timing',
    title: 'Target Receding Swash & Shell Beds',
    detail:
      'Walk slowly along the upper swash band right after a wave recedes—wet fossil enamel briefly glistens darker than dry quartz sand.',
    priority: 'technique',
  },
];
