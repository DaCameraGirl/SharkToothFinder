# Fossil sources and rights

What the reference library, the identifier and the measuring tool are based on. Checked on December 27, 2026. The facts themselves are
in `src/data/toothTypes.ts`, each with its source. A fact without a source is left out and shown as "No sourced figure".

## Sources

| Key in the code | Source | Used for |
|---|---|---|
| `key` | Florida Museum, Key to the Common Genera of Neogene Fossil Shark Teeth | Which visible features separate the types |
| `terms` | Florida Museum, Tooth Morphology and Glossary | Names of the parts |
| `hastalis` | Florida Museum, Carcharodon hastalis | Age and size of the broad-toothed mako, the band on megalodon, size of lemon shark teeth |
| `venice` | Maisch, Becker, Perez and Shimada 2025, Palaeontologia Electronica, https://doi.org/10.26879/1529, CC BY 4.0 | Descriptions, and the largest measured tooth of most types at Venice, Florida |
| `review` | Höltke, Maxwell and Rasser 2024, Diversity 16(3), 147, https://doi.org/10.3390/d16030147, CC BY 4.0 | Age ranges, and the largest sizes of three types |
| `nhm` | Natural History Museum, London, Megalodon | Size, age and range of megalodon, size of great white teeth |
| `society` | R. W. Purdy, Fossil Shark Teeth, The Paleontological Society | The limit that species cannot be settled from isolated teeth |

Both papers were downloaded and the figures compared with their text. The museum pages were read online.

## Not used, and why

- The elasmo-research.org tooth guide. Its address now shows a casino page. Do not link it.
- Maryland Geological Survey fossil pages. They give names without the facts needed here.
- Purdy and others 2001 on Lee Creek Mine. The file could not be obtained, so nothing is cited from it.
- The size of the living tiger shark's teeth is not the 23.18 mm in the Venice paper. That tooth belongs to an extinct relative.

## Rights

- **Diagrams** are original. `ToothDrawing.tsx` draws them from a few numbers per type. No museum picture was copied or traced. They are
  labeled as simplified diagrams.
- **Text** is written for this app. Facts are cited, and no passages are copied.
- **Photos** of real specimens are not included. Adding any needs a license that allows sale in an app, with the credit in `PHOTO_CREDITS.md`.

## Limits of the identifier

- It compares the person's own answers with 13 types. It does not look at the photo and does not recognize a tooth.
- Shape and lean can be filled in from marked points. Edges, grooves, the band and side points are always judged by eye.
- It names at most three types to compare. With too few answers, with contradictions or with more than three types left, it says that
  it cannot tell. It shows no percentage, because no test supports one.
- **It has not been tested with experts or with a labeled set of identified teeth.** Its unit tests prove that it follows the sources,
  not that people reach the right answer with it. State no accuracy.
- It covers common teeth of the last 23 million years, mostly of the eastern United States. Older teeth will not match.
- An age belongs to the type, never to the tooth in hand.

## Limits of measuring

- The likely error covers point placement and a tilt of a few degrees. It does not cover a curved, tilted or partly covered tooth, a coin
  lying lower or higher than the tooth, or lens distortion near the edge of a photo.
- A second pair of coin points reveals a tilted phone. Without it the result says that a tilt would go unnoticed.
- With a missing tip or root, the sizes that depend on it are given as "at least".
- **No comparison with calipers has been made yet.** Step 12 in `DEVICE_TEST.md` is the first one.
