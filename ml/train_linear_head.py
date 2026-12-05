"""
Trains a lightweight logistic regression head on labeled morphometric CSV data
and exports JSON weights compatible with HybridSharkToothDetector.loadTrainedWeights().
Never fabricates training data or accuracy metrics.
"""

import argparse
import csv
import json
from pathlib import Path
from typing import List

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report
from sklearn.model_selection import train_test_split


FEATURE_COLS = [
    "triangularity",
    "symmetryScore",
    "enamelColorScore",
    "enamelGlossRatio",
    "serrationDensity",
    "rootIndentationRatio",
    "solidity",
    "textureContrast",
]


def main() -> None:
    parser = argparse.ArgumentParser(description="Train morphometric hybrid head.")
    parser.add_argument("--csv", type=Path, required=True, help="Labeled morphometric CSV")
    parser.add_argument(
        "--license-note",
        type=str,
        required=True,
        help="Explicit dataset license attribution",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path("ml/artifacts/trained_head_weights.json"),
    )
    args = parser.parse_args()

    X: List[List[float]] = []
    y: List[int] = []
    with args.csv.open("r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            X.append([float(row[col]) for col in FEATURE_COLS])
            y.append(int(row["label"]))

    X_arr = np.asarray(X, dtype=np.float64)
    y_arr = np.asarray(y, dtype=np.int32)

    X_train, X_val, y_train, y_val = train_test_split(
        X_arr, y_arr, test_size=0.25, random_state=42, stratify=y_arr
    )

    clf = LogisticRegression(max_iter=500, class_weight="balanced")
    clf.fit(X_train, y_train)

    val_preds = clf.predict(X_val)
    print(classification_report(y_val, val_preds, digits=3))

    weights_dict = {col: float(w) for col, w in zip(FEATURE_COLS, clf.coef_[0])}
    payload = {
        "version": "1.0.0-trained-head",
        "licenseNote": args.license_note,
        "trainingDataSummary": f"Trained on {len(X_arr)} labeled samples ({args.csv.name}).",
        "bias": float(clf.intercept_[0]),
        "weights": weights_dict,
    }

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Saved trained weights to {args.out}")


if __name__ == "__main__":
    main()
