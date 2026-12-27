# Detector 2.2.0 acceptance

December 27, 2026. This adds to `DETECTOR_2.2.0.md`, which holds the comparison with 2.1.0 (49 of 52 test teeth, up from 46).
Nothing was trained, tuned or changed because of these results. The Normal setting stays at 0.55.

**Result: it finds clear teeth well and does make wrong marks on ordinary beach objects.** That is why the app says "Likely tooth" or
"Not sure" and asks the person to look closer. No result here comes from a real phone or a real beach visit.

## Fresh photos, through the app's own photo code

74 openly licensed Wikimedia Commons photos, gathered after 2.2.0 was trained. The tooth boxes were drawn by eye before the detector
ran. By file number and title, none is in the training, validation or older benchmark lists. One plain sand photo (`wm_83062420`) is by
a photographer whose tooth photos are in the detector's photo collection. Sources and licenses are in `ml/benchmark/acceptance.json`.

| At Normal | Photos | Teeth | Found | Wrong marks |
|---|---|---|---|---|
| Teeth on wet shingle | 1 | 1 | 1 | 1 |
| Teeth in collections | 5 | 39 | 38 | 1 |
| Sea glass | 16 | 0 | | 5 |
| Driftwood | 5 | 0 | | 1 |
| Litter | 11 | 0 | | 13 |
| Stones | 11 | 0 | | 4 |
| Sand | 13 | 0 | | 5 |
| Shells | 3 | 0 | | 2 |
| Seaweed and wrack | 9 | 0 | | 2 |

- 39 of 40 teeth found. 33 of the 40 are in two photos, so this is a small sample of photos, not 40 separate tests.
- 43 of the 68 photos without teeth had no mark. The other 25 had 32 marks between them.
- Litter is the weakest group. Dark holes in plastic and pointed dark glass were marked.
- 19 of the 32 wrong marks are specks under 4% of the picture.
- At the Fewer setting (0.65) the same photos give 38 of 40 teeth and 6 wrong marks.

Repeat it with `npm run benchmark -- --photos ml/benchmark/acceptance.json`.

## One change at a time

69 real teeth and 69 real shell or debris pieces, cut from photos the detector never trained on, laid on 23 beach photos it never saw.
Everything stays the same except one thing. The starting point is 110 pixels, daylight, seen from above, uncovered, on dry sand.

**These are composites, not beach photos. They show what weakens the detector. They are not an accuracy figure.**

| Changed | Teeth marked (69) | Pieces marked by mistake (69) |
|---|---|---|
| Longest side 24 pixels | 41 | 0 |
| Longest side 32 pixels | 52 | 3 |
| Longest side 48 pixels | 58 | 4 |
| Longest side 80 pixels | 67 | 1 |
| Longest side 110 pixels | 66 | 0 |
| Longest side 160 pixels | 66 | 0 |
| Light: day | 66 | 0 |
| Light: dim | 66 | 0 |
| Light: harsh | 64 | 0 |
| Light: low sun | 65 | 0 |
| Light: glare | 63 | 0 |
| Seen 0 degrees from straight above | 66 | 0 |
| Seen 30 degrees from straight above | 65 | 0 |
| Seen 45 degrees from straight above | 63 | 0 |
| Seen 60 degrees from straight above | 54 | 3 |
| 0% of the tooth under sand | 66 | 0 |
| 25% of the tooth under sand | 62 | 1 |
| 40% of the tooth under sand | 57 | 2 |
| 55% of the tooth under sand | 49 | 4 |
| Sand: dry | 66 | 0 |
| Sand: wet | 67 | 1 |

- Small size, a steep angle and sand cover cost the most. Light and wetness changed little in these pictures.
- "Wet" darkens the object and uses photos of wet sand. "Glare" is drawn. Real reflections may be harder.
- Objects lie near the corners of the picture, away from the shell or seaweed that each beach photo shows.

Repeat it with `python ml/detector/conditions.py <checkpoint.pt>`. It needs the private photo cache.

## What was covered

| Asked for | Real photos | Pasted pictures only |
|---|---|---|
| Shells, stones, glass, wood, litter, seaweed | Yes | Shell and debris pieces |
| Lighting | Whatever the photos had, not measured separately | Day, dim, harsh, low sun, glare |
| Dry and wet sand with a tooth | 3 test teeth on sand in the earlier test, 1 on wet shingle here | Yes |
| Partial burial | No confirmed photos | Yes |
| Tooth size | Large and medium, few tiny ones | 24 to 160 pixels |
| Viewing angle | Mostly from above | 0 to 60 degrees |

## Still needed

- Confirmed teeth photographed on real dry and wet sand, some partly covered, by a real phone.
- The physical phone checklist in `RELEASE.md`.
- A new test set before the next detector. These photos have now been looked at.

## Third set, for version 1.1

December 27, 2026. 28 more Wikimedia Commons photos, none in an earlier list: 13 with teeth, 15 of beaches, stones, shells and wrack without
teeth. Boxes were drawn by eye before the detector ran, once, on a computer. Nothing was tuned. Sources and licenses are in
`ml/benchmark/acceptance_1_1.json`.

| At Normal | Photos | Teeth | Found | Wrong marks |
|---|---|---|---|---|
| Tooth covers less than a third of the photo | 6 | 10 | 8 | 1 in all 13 tooth photos |
| Tooth covers more than 60% of the photo | 7 | 7 | 2 | |
| Shells, and wrack | 6 | 0 | | 1 |
| Dark stones and dark sand | 6 | 0 | | 3 |
| Light sand, wet and dry | 2 | 0 | | 0 |
| A grill on sand | 1 | 0 | | 2 |

- **New weakness: extreme close-ups.** A tooth that nearly fills the picture is usually missed. The guide now says to leave sand around the
  tooth. Improving it needs new training photos, and these must not be used for that.
- 10 of the 15 photos without teeth had no mark.
- Three of the 13 tooth photos show the same tooth. All are of single teeth or small groups in good light. None lies on a beach.
- This is too small for a percentage. Do not add it to the earlier sets to get one, because the kinds of photo differ.
