# Tooth detector

One small network (about 3 million parameters, 11.5 MB) that marks likely shark teeth. The app runs it on the
device through ONNX Runtime. Its backbone is torchvision's MobileNetV3-Large (BSD license).

**Do not use Ultralytics YOLO here.** Its AGPL license does not fit a closed commercial app.

| Step | Command |
|---|---|
| Collect licensed photos | `python ml/detector/collect.py meta`, then `images` |
| Cut teeth out of plain backgrounds | `python ml/detector/cutouts.py <photos> <out>`, then review with `cutsheet.py` |
| Train | `python ml/detector/train.py <name> <steps> [--start checkpoint]` |
| Find hard false alarms in training photos | `python ml/detector/mine.py <checkpoint>` |
| Measure | `python ml/detector/evaluate.py <checkpoint>` |
| Compare two detectors | `compare.py <old> <new>`, and `curve.py` for equal numbers of false marks |
| Found by tooth size in pixels | `python ml/detector/by_pixels.py <checkpoint>` |
| Effect of size, light, angle, sand cover and wetness | `cut_finds.py <sheet.jpg> --held-out` once, then `conditions.py <checkpoint>` |
| Fresh photos through the app's own code | `npm run benchmark -- --photos ml/benchmark/acceptance.json` |
| Export for the app | `.venv/Scripts/python ml/detector/export.py <checkpoint> assets/model/tooth-detector.onnx` |
| Update photo credits | `python ml/detector/credits.py` |

## Rules

- Training scenes are real tooth photos pasted onto real beach photos. Results are only ever measured on real photos.
- Only teeth listed in `curation/` were checked by eye. Add new ones there after looking at them.
- Splits are by photographer, so one person's photos are never in both training and test.
- Choose thresholds and models on the `val_` sets. Look at the `test_` sets once, for the final model.
- Compare detectors at equal numbers of false marks. The same score does not mean the same in two models.
- Tag the old model as `detector-<version>` before replacing it, and write a report like `docs/DETECTOR_2.2.0.md`.
- After changing the model, update `src/data/modelCard.ts` with the measured thresholds.
