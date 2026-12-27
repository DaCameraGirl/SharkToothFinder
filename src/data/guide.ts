export interface GuideNote {
  title: string;
  body: string;
}

export const SCANNING_TIPS: GuideNote[] = [
  { title: 'Hold it close', body: 'Keep the phone 15 to 30 cm above the sand, facing straight down. Small teeth are only a few dots in the picture from higher up.' },
  { title: 'Move slowly', body: 'A blurry picture hides edges. Pause over patches of shells and gravel.' },
  { title: 'Avoid glare', body: 'If wet sand shines, tilt the phone a little or stand so your shadow covers the spot.' },
  { title: 'Take a photo', body: 'Snap and Photo examine a picture in more detail than live scanning, so use them when a patch looks promising.' },
  { title: 'Leave room around it', body: 'Keep sand visible on all sides. A tooth that fills the whole picture is often missed.' },
];

export const TOOTH_CLUES: GuideNote[] = [
  { title: 'Two parts', body: 'A complete tooth has a smooth, glossy crown and a duller, rougher root. Shell is usually the same all over.' },
  { title: 'Edges', body: 'Look for a point with two clean edges. Some species have tiny saw teeth along them, and others are smooth.' },
  { title: 'Color', body: 'Fossil teeth take up minerals from the ground around them, so they can be black, gray, brown or tan. Color does not tell you the species or the age.' },
  { title: 'Age', body: 'You cannot read the age from the tooth alone. It depends on the layer it came from, and beach teeth have usually washed out of theirs.' },
];

export const COLLECTING_NOTES: GuideNote[] = [
  { title: 'Rules differ by place', body: 'In Florida, shark and ray teeth can be kept without a fossil permit, but other vertebrate fossils from state land need one. Many parks allow no collecting. Check with whoever manages your beach.' },
  { title: 'Look after yourself', body: 'Watch the tide and waves, stay away from unstable cliffs, and look up often.' },
];

export const GUIDE_SOURCES = [
  { title: 'Key to fossil shark teeth, Florida Museum', url: 'https://www.floridamuseum.ufl.edu/discover-fish/sharks/fossil/shark-tooth-id-guide' },
  { title: 'Carcharodon hastalis, Florida Museum', url: 'https://www.floridamuseum.ufl.edu/florida-vertebrate-fossils/species/carcharodon-hastalis/' },
  { title: 'Tooth shapes and terms, Florida Museum', url: 'https://www.floridamuseum.ufl.edu/discover-fish/sharks/fossil/shark-teeth' },
  { title: 'Florida Fossil Permit', url: 'https://www.floridamuseum.ufl.edu/florida-fossil-permit/' },
];
