"""Train TF-IDF + XML Feature + SVM structure classifier with leakage-free grouped split."""
from __future__ import annotations

import json
import sys
import time
from collections import Counter
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    precision_recall_fscore_support,
)
from sklearn.model_selection import StratifiedGroupKFold
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import LinearSVC

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from features import CLASS_LABELS, XMLStructureExtractor, preprocess_text

DATA_CSV = BASE_DIR / "data" / "structure_dataset.csv"
MODELS_DIR = BASE_DIR / "models"
ARTIFACTS_DIR = BASE_DIR / "artifacts"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

MODEL_OUT = MODELS_DIR / "structure_svm.joblib"
EVAL_CACHE_OUT = ARTIFACTS_DIR / "svm_eval_cache.json"


def train_and_evaluate() -> dict:
    df = pd.read_csv(DATA_CSV)
    df["text"] = df["text"].fillna("").astype(str)
    df["clean_text"] = df["text"].map(preprocess_text)
    df["is_bold"] = df["is_bold"].fillna(0).astype(int)
    df["is_center"] = df["is_center"].fillna(0).astype(int)
    df["group_key"] = df["clean_text"]

    # Leakage-free stratified 5-fold group split (fold 0 = ~20% unseen texts)
    sgkf = StratifiedGroupKFold(n_splits=5, shuffle=True, random_state=42)
    splits = list(sgkf.split(df, df["label"], groups=df["group_key"]))
    train_idx, test_idx = splits[0]

    train_df = df.iloc[train_idx].reset_index(drop=True)
    test_df = df.iloc[test_idx].reset_index(drop=True)

    # Confirm zero text overlap between train and test
    overlap = set(train_df["clean_text"]) & set(test_df["clean_text"])
    assert len(overlap) == 0, f"Leakage detected: {len(overlap)} overlapping texts"

    preprocessor = ColumnTransformer(
        transformers=[
            (
                "tfidf",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    max_features=3500,
                    sublinear_tf=True,
                ),
                "clean_text",
            ),
            (
                "xml",
                Pipeline([
                    ("extract", XMLStructureExtractor()),
                    ("scale", StandardScaler()),
                ]),
                ["text", "is_bold", "is_center"],
            ),
        ]
    )

    base_svm = LinearSVC(C=1.0, class_weight="balanced", random_state=42, max_iter=8000)
    calibrated_svm = CalibratedClassifierCV(base_svm, cv=3, method="sigmoid")

    pipeline = Pipeline([
        ("features", preprocessor),
        ("classifier", calibrated_svm),
    ])

    t0 = time.perf_counter()
    pipeline.fit(train_df[["text", "clean_text", "is_bold", "is_center"]], train_df["label"])
    train_seconds = round(time.perf_counter() - t0, 3)

    y_true = test_df["label"].tolist()
    y_pred = pipeline.predict(test_df[["text", "clean_text", "is_bold", "is_center"]]).tolist()

    acc = float(accuracy_score(y_true, y_pred))
    prec_w, rec_w, f1_w, _ = precision_recall_fscore_support(
        y_true, y_pred, average="weighted", zero_division=0
    )
    prec_m, rec_m, f1_m, _ = precision_recall_fscore_support(
        y_true, y_pred, average="macro", zero_division=0
    )
    cm = confusion_matrix(y_true, y_pred, labels=CLASS_LABELS).tolist()
    cls_report = classification_report(
        y_true, y_pred, labels=CLASS_LABELS, output_dict=True, zero_division=0
    )

    joblib.dump(pipeline, MODEL_OUT)

    train_dist = Counter(train_df["label"].tolist())
    test_dist = Counter(y_true)
    summary = {
        "model_type": "TF-IDF (1-2 gram) + XML Features + Calibrated LinearSVC (SVM)",
        "total_rows": int(len(df)),
        "train_rows": int(len(train_df)),
        "test_rows": int(len(test_df)),
        "train_seconds": train_seconds,
        "labels": CLASS_LABELS,
        "train_distribution": {lbl: int(train_dist.get(lbl, 0)) for lbl in CLASS_LABELS},
        "test_distribution": {lbl: int(test_dist.get(lbl, 0)) for lbl in CLASS_LABELS},
        "metrics": {
            "accuracy": round(acc, 4),
            "precision_weighted": round(float(prec_w), 4),
            "recall_weighted": round(float(rec_w), 4),
            "f1_weighted": round(float(f1_w), 4),
            "precision_macro": round(float(prec_m), 4),
            "recall_macro": round(float(rec_m), 4),
            "f1_macro": round(float(f1_m), 4),
        },
        "per_class": {
            lbl: {
                "precision": round(float(cls_report[lbl]["precision"]), 4),
                "recall": round(float(cls_report[lbl]["recall"]), 4),
                "f1_score": round(float(cls_report[lbl]["f1-score"]), 4),
                "support": int(cls_report[lbl]["support"]),
            }
            for lbl in CLASS_LABELS
        },
        "confusion_matrix": cm,
        "model_path": str(MODEL_OUT),
    }

    EVAL_CACHE_OUT.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"Trained SVM saved -> {MODEL_OUT} ({train_seconds}s)")
    print(
        f"Test Accuracy={summary['metrics']['accuracy']:.4f} | "
        f"Precision={summary['metrics']['precision_weighted']:.4f} | "
        f"Recall={summary['metrics']['recall_weighted']:.4f} | "
        f"F1={summary['metrics']['f1_weighted']:.4f}"
    )
    return summary


if __name__ == "__main__":
    train_and_evaluate()
