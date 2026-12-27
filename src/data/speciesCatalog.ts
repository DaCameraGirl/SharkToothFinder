import { FossilSpeciesProfile } from '@/types/domain';

// Descriptions follow the Florida Museum pages listed in src/data/guide.ts.
export const FOSSIL_SPECIES_CATALOG: FossilSpeciesProfile[] = [
  {
    id: 'carcharodon_megalodon',
    commonName: 'Megalodon',
    scientificName: 'Otodus megalodon',
    hasSerrations: 'coarse',
    crownShape: 'broad_triangular',
    rootShape: 'flared_heavy',
    description:
      'Thick and triangular with serrated edges. A band called the bourlette sits between the crown and the root.',
    lookalikes: ['Great white', 'Broad-toothed mako with a chipped edge'],
  },
  {
    id: 'carcharodon_carcharias',
    commonName: 'Great white',
    scientificName: 'Carcharodon carcharias',
    hasSerrations: 'coarse',
    crownShape: 'broad_triangular',
    rootShape: 'bilobed_u',
    description:
      'Triangular and serrated like a megalodon tooth, without the bourlette band above the root.',
    lookalikes: ['Megalodon', 'Bull shark'],
  },
  {
    id: 'isurus_hastalis',
    commonName: 'Broad-toothed mako',
    scientificName: 'Carcharodon hastalis, also called Cosmopolitodus hastalis',
    hasSerrations: 'none',
    crownShape: 'broad_triangular',
    rootShape: 'bilobed_u',
    description:
      'Upper teeth are broad triangles with smooth edges. Lower teeth are narrower with a deeper notch in the root.',
    lookalikes: ['Great white with worn serrations', 'Megalodon'],
  },
  {
    id: 'carcharias_taurus',
    commonName: 'Sand tiger',
    scientificName: 'Carcharias taurus',
    hasSerrations: 'none',
    crownShape: 'narrow_blade',
    rootShape: 'bilobed_u',
    description:
      'Narrow and strongly curved, with smooth edges. Small side points beside the crown may be present or broken off.',
    lookalikes: ['Lemon shark', 'Lower teeth of other sharks'],
  },
  {
    id: 'galeocerdo_cuvier',
    commonName: 'Tiger shark',
    scientificName: 'Galeocerdo',
    hasSerrations: 'coarse',
    crownShape: 'curved_hook',
    rootShape: 'asymmetric',
    description:
      'Leans to one side, with a deep notch in one edge and serrations on the shoulder below it.',
    lookalikes: ['Snaggletooth', 'Requiem sharks'],
  },
  {
    id: 'hemipristis_serra',
    commonName: 'Snaggletooth',
    scientificName: 'Hemipristis serra',
    hasSerrations: 'coarse',
    crownShape: 'curved_hook',
    rootShape: 'flared_heavy',
    description:
      'Large, coarse serrations on a curved crown. Lower front teeth look very different: narrow, with small side points.',
    lookalikes: ['Tiger shark'],
  },
  {
    id: 'carcharhinus_leucas',
    commonName: 'Bull and other requiem sharks',
    scientificName: 'Carcharhinus',
    hasSerrations: 'fine',
    crownShape: 'broad_triangular',
    rootShape: 'bilobed_u',
    description:
      'A large group whose teeth are hard to tell apart. Uppers are usually serrated triangles, and lowers are narrower.',
    lookalikes: ['Lemon shark', 'Tiger shark'],
  },
  {
    id: 'negaprion_brevirostris',
    commonName: 'Lemon shark',
    scientificName: 'Negaprion brevirostris',
    hasSerrations: 'none',
    crownShape: 'narrow_blade',
    rootShape: 'narrow_peg',
    description:
      'A narrow, smooth crown on a wide root, with only a shallow groove or none across the root.',
    lookalikes: ['Lower teeth of requiem sharks', 'Sand tiger'],
  },
];
