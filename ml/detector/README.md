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
| Export for the app | `.venv/Scripts/python ml/detector/export.py <checkpoint> assets/model/tooth-detector.onnx` |
| Update photo credits | `python ml/detector/credits.py` |

## Rules

- Training scenes are real tooth photos pasted onto real beach photos. Results are only ever measured on real photos.
- Only teeth listed in `curation/` were checked by eye. Add new ones there after looking at them.
- Splits are by photographer, so one person's photos are never in both training and test.
- Choose thresholds and models on the `val_` sets. Look at the `test_` sets once, for the final model.
- After changing the model, update `src/data/modelCard.ts` with the measured thresholds.
