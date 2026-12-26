# Shark Tooth Finder

Mobile computer vision application for beach shark tooth fossil hunting, morphometric analysis, uncertainty-aware species hypotheses, and offline discovery mapping.

## Capabilities

- **Live Camera & Photo Scanning**: Real-time candidate detection on surface-exposed and partially sand-emerged shark teeth (explicitly surface-only; ordinary smartphone cameras cannot penetrate sand).
- **Coastal Visual Enhancement**: Specular glare suppression, 4×4 adaptive local contrast, Sobel edge energy boost, and enameloid-vs-sand color separation with `Bright Sun`, `Wet Surf`, `Shell Bed`, and `Overcast` presets.
- **Hybrid Morphometric + ML Pipeline**: Measures crown triangularity, apex angle, bilateral symmetry, bilobed root indentation, marginal serration density, enamel coloration, texture contrast, and gloss reflectivity while penalizing shells, rocks, sea glass, and beach debris.
- **Persistent Candidate Tracking**: IoU + centroid multi-frame tracker (`T-01`, `T-02`, ...) with dwell-frame hysteresis for optional haptic and audible alerts.
- **Magnified Loupe Inspection & Fossil ID**: Interactive 1.5×–4.0× inspection modal with top-3 species hypotheses and explicit uncertainty reporting.
- **Offline Collection & Zero-API GPS Map**: Persistent local fossil collection (`AsyncStorage`) and offline SVG coordinate discovery map (`expo-location`, optional).

## Verification & Development

```bash
npm ci
npm run typecheck
npm test
npm run check:native
npm run build:web
```

See [AGENTS.md](AGENTS.md) for all checks and [docs/CHECKPOINT.md](docs/CHECKPOINT.md) for current status and known limits.

## Offline ML & Beach Photo Evaluation

Place real beach photographs (e.g., December 4, 2026 capture set) into `ml/datasets/raw/dec04_2026/` and run:

```bash
python ml/evaluate_photos.py
```

## Showcase Integration

See [`showcase/project-metadata.json`](showcase/project-metadata.json) for DaCameraGirl Software Studios website integration metadata.
