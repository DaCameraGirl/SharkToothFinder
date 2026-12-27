# Detector 2.2.0 compared with 2.1.0

December 27, 2026. Real, openly licensed photos, split by photographer. Neither detector trained on any photo below.

**Decision: replace 2.1.0.** It finds more teeth with fewer false marks in total, and lost none that 2.1.0 found on the test photos.

## Test photos, scored once

Settings were fixed on the validation photos first: score 0.5 for 2.1.0 and 0.55 for 2.2.0, both the app's Normal setting.

| | Photo, 2.1.0 | Photo, 2.2.0 | Live, 2.1.0 | Live, 2.2.0 |
|---|---|---|---|---|
| **Teeth found (52)** | 46 | **49** | 45 | **49** |
| In hands and collections (49) | 43 | 46 | 42 | 46 |
| On sand (3) | 3 | 3 | 3 | 3 |
| Dark teeth (39) | 38 | 38 | 37 | 38 |
| Light teeth (6) | 3 | 6 | 3 | 6 |
| In between (7) | 5 | 5 | 5 | 5 |
| **False marks, 179 photos without teeth** | 55 | 53 | 7 | 6 |
| Shells and the rest (108 photos) | 24 | 31 | 3 | 1 |
| Crabs and other animals (34) | 12 | 7 | 1 | 1 |
| Seaweed and plants (15) | 13 | 7 | 2 | 2 |
| Ray and skate egg cases or plates (22) | 6 | 8 | 1 | 2 |
| False marks, 52 photos with teeth | 9 | 4 | 1 | 1 |

"Live" is a still photo shrunk to a live frame, not a moving phone.

## Tooth size

The same 52 test teeth, with each photo shrunk until the tooth has this many pixels.

| Pixels | 16 | 20 | 24 | 32 | 48 | 80 | 140 |
|---|---|---|---|---|---|---|---|
| 2.1.0 | 5 | 14 | 22 | 38 | 44 | 46 | 42 |
| 2.2.0 | 7 | 19 | 27 | 38 | 46 | 49 | 49 |

## Validation photos

These chose the settings, so they are not a fresh result. 114 teeth, 130 photos without teeth.

| | 2.1.0 at 0.5 | 2.2.0 at 0.55 |
|---|---|---|
| Teeth found | 93 | 102 |
| Under 10% of the picture (8) | 2 | 4 |
| False marks, photos without teeth | 45 | 39 |
| False marks, photos with teeth | 5 | 10 |

| 2.2.0 setting | Teeth found | False marks per photo without teeth |
|---|---|---|
| Fewer, 0.65 | 99 | 0.10 |
| Normal, 0.55 | 102 | 0.30 |
| More, 0.45 | 107 | 0.98 |

## The owner's December 4 beach

8 private photos without confirmed teeth, never trained on. Marks fell from 15 to 3 in photo mode, and there are none in live mode.
Earlier checkpoints were looked at on these photos, so this is not fully independent. One dark triangular piece in IMG_0429 is still
unidentified and may be a tooth, so not every mark is certainly false.

## The app's own code

`npm run benchmark` runs the app's photo code on 57 older photos (31 teeth, 31 photos without teeth). Both detectors find 20 teeth at Normal.
False marks per photo without teeth fall from 0.7 to 0.3. This is the closest to what the app does, and it shows no gain in teeth found.

## What this does not show

- **Beach reliability.** The test has 3 teeth on sand, validation 8. Wet and dry sand cannot be separated.
- **Small teeth.** No test photo has a tooth under 10% of the picture. The size table shrinks larger teeth, which is easier than a real
  tiny tooth. Most teeth under 24 pixels are still missed.
- **Buried teeth.** No confirmed photos exist to measure this. A fully buried tooth can never be seen.
- **Size of the gain.** Three or four more teeth of 52 is a small sample.
- **Labels.** Boxes were proposed by 2.1.0 and checked by eye, with missed teeth added. That can only favor 2.1.0.
- **Phones.** Speed, heat and battery use on a real phone are unknown. The network has the same size and shape as before.

## Rollback

2.1.0 is tag `detector-2.1.0`. Restore both files together, because the scores do not mean the same in both:

`git checkout detector-2.1.0 -- assets/model/tooth-detector.onnx src/data/modelCard.ts`

| Model | SHA-256 |
|---|---|
| 2.1.0 | `780de4cd4952e439facde3623a3a9008565a1c1e93a57b03cc8a58bd0f1af250` |
| 2.2.0 | `a52076d7598a25af383a81d79fe2ced8435343dcb1140b9d1a5157624a998663` |

The test photos are now used. The next model needs new ones.
