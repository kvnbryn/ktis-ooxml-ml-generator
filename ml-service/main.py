"""Local FastAPI Machine Learning & NLP Microservice for KTIS Format Generator (no third-party AI APIs)."""
from __future__ import annotations

import csv
import json
import os
import sys
from pathlib import Path
from typing import Any

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from evaluate_models import evaluate_spell_checker, generate_thesis_charts
from features import CLASS_LABELS, preprocess_text
from spell_checker import LocalSpellChecker
from train_ngram import train_ngram
from train_structure_svm import train_and_evaluate

DATA_DIR = BASE_DIR / "data"
STRUCTURE_CSV_PATH = DATA_DIR / "structure_dataset.csv"
BIGRAM_CORPUS_PATH = DATA_DIR / "bigram_corpus.txt"
MODEL_PATH = BASE_DIR / "models" / "structure_svm.joblib"
EVAL_REPORT_PATH = BASE_DIR / "artifacts" / "evaluation_report.json"

app = FastAPI(
    title="KTIS Local Machine Learning & NLP Service",
    description="Klasifikasi struktur dokumen (TF-IDF + SVM) & koreksi ejaan lokal (Damerau-Levenshtein + Bigram N-Gram) tanpa API eksternal.",
    version="1.1.0",
)

default_origins = "http://localhost:3000,http://127.0.0.1:3000"
allowed_origins = [
    o.strip() for o in os.environ.get("ALLOWED_ORIGINS", default_origins).split(",") if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

svm_pipeline = joblib.load(MODEL_PATH) if MODEL_PATH.exists() else None
spell_checker = LocalSpellChecker()


class BlockInput(BaseModel):
    index: int
    text: str
    isBold: bool = False
    isCenter: bool = False
    italicWords: list[str] = Field(default_factory=list)
    hasImage: bool = False
    hasTable: bool = False


class DictionaryOverrides(BaseModel):
    extraKbbi: list[str] = Field(default_factory=list)
    extraTidakBaku: dict[str, str] = Field(default_factory=dict)
    extraForeign: list[str] = Field(default_factory=list)


class AnalyzeRequest(BaseModel):
    blocks: list[BlockInput]
    dictionaries: DictionaryOverrides | None = None


class FeedbackSample(BaseModel):
    text: str
    label: str
    isBold: bool = False
    isCenter: bool = False


class RetrainRequest(BaseModel):
    feedbackSamples: list[FeedbackSample] = Field(default_factory=list)
    corpusParagraphs: list[str] = Field(default_factory=list)


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "svmLoaded": svm_pipeline is not None,
        "vocabKbbiCount": len(spell_checker.kbbi_words),
        "tidakBakuCount": len(spell_checker.tidak_baku),
        "foreignCount": len(spell_checker.foreign_single) + len(spell_checker.foreign_phrases),
        "ngramBigramsCount": len(spell_checker.bigram),
    }


@app.get("/evaluation")
def get_evaluation() -> dict[str, Any]:
    if not EVAL_REPORT_PATH.exists():
        return {"error": "Evaluation report not generated yet."}
    return json.loads(EVAL_REPORT_PATH.read_text(encoding="utf-8"))


@app.post("/analyze")
def analyze_document(req: AnalyzeRequest) -> dict[str, Any]:
    if req.dictionaries:
        spell_checker.load_dictionaries(
            extra_kbbi=req.dictionaries.extraKbbi,
            extra_tidak_baku=req.dictionaries.extraTidakBaku,
            extra_foreign=req.dictionaries.extraForeign,
        )

    text_blocks = [b for b in req.blocks if b.text.strip() and not b.hasTable]
    classified_blocks: list[dict[str, Any]] = []
    all_corrections: list[dict[str, Any]] = []

    pred_map: dict[int, tuple[str, float, list[dict[str, Any]]]] = {}
    if text_blocks and svm_pipeline is not None:
        df_in = pd.DataFrame([
            {
                "text": b.text,
                "clean_text": preprocess_text(b.text),
                "is_bold": int(b.isBold),
                "is_center": int(b.isCenter),
            }
            for b in text_blocks
        ])
        preds = svm_pipeline.predict(df_in).tolist()
        probs = svm_pipeline.predict_proba(df_in)
        classes = list(svm_pipeline.classes_)

        for pos, b in enumerate(text_blocks):
            cls_label = preds[pos]
            cls_idx = classes.index(cls_label)
            conf = round(float(probs[pos][cls_idx]), 4)
            ranked_probs = sorted(
                [
                    {"label": classes[i], "prob": round(float(probs[pos][i]), 4)}
                    for i in range(len(classes))
                ],
                key=lambda x: x["prob"],
                reverse=True,
            )[:3]
            pred_map[b.index] = (cls_label, conf, ranked_probs)

    for b in req.blocks:
        alpha_chars = [ch for ch in b.text if ch.isalpha()]
        caps_ratio = round(
            sum(1 for ch in alpha_chars if ch.isupper()) / max(len(alpha_chars), 1), 3
        )
        word_count = len(b.text.split())
        label, conf, class_probs = pred_map.get(b.index, ("Paragraf Isi", 1.0, []))

        classified_blocks.append({
            "index": b.index,
            "text": b.text,
            "predictedLabel": label,
            "confidence": conf,
            "classProbs": class_probs,
            "xmlFeatures": {
                "wordCount": word_count,
                "capsRatio": caps_ratio,
                "isBold": b.isBold,
                "isCenter": b.isCenter,
            },
            "isBold": b.isBold,
            "isCenter": b.isCenter,
            "hasImage": b.hasImage,
            "hasTable": b.hasTable,
        })
        if b.text.strip() and not b.hasTable and label != "Daftar Pustaka":
            italic_set = {w.lower() for w in b.italicWords}
            block_sugg = spell_checker.check_block(
                b.text, block_index=b.index, already_italic_words=italic_set
            )
            all_corrections.extend(block_sugg)

    return {
        "totalBlocks": len(classified_blocks),
        "blocks": classified_blocks,
        "corrections": all_corrections,
        "summary": {
            "typoCount": sum(1 for c in all_corrections if c["type"] == "TYPO"),
            "tidakBakuCount": sum(1 for c in all_corrections if c["type"] == "TIDAK_BAKU"),
            "morfosintaksisCount": sum(1 for c in all_corrections if c["type"] == "MORFOSINTAKSIS"),
            "realWordCount": sum(1 for c in all_corrections if c["type"] == "REAL_WORD_ERROR"),
            "istilahAsingCount": sum(1 for c in all_corrections if c["type"] == "ISTILAH_ASING"),
        },
    }


@app.post("/retrain")
def retrain_models(req: RetrainRequest) -> dict[str, Any]:
    global svm_pipeline, spell_checker

    accuracy_before: float | None = None
    if EVAL_REPORT_PATH.exists():
        try:
            prev = json.loads(EVAL_REPORT_PATH.read_text(encoding="utf-8"))
            accuracy_before = float(prev["structure_classification"]["metrics"]["accuracy"])
        except Exception:
            accuracy_before = None

    # 1. Load existing CSV rows and merge feedback samples cleanly without duplicates
    existing_rows: list[dict[str, Any]] = []
    if STRUCTURE_CSV_PATH.exists():
        with STRUCTURE_CSV_PATH.open("r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            for r in reader:
                existing_rows.append({
                    "text": r["text"],
                    "label": r["label"],
                    "is_bold": int(r["is_bold"]),
                    "is_center": int(r["is_center"]),
                    "source": r.get("source", "seed"),
                    "is_perturbed": int(r.get("is_perturbed", 0)),
                })

    seen_keys = {
        (r["text"].strip(), r["label"], int(r["is_bold"]), int(r["is_center"]))
        for r in existing_rows
    }

    added_samples = 0
    for sample in req.feedbackSamples:
        clean_t = " ".join(sample.text.split()).strip()
        if len(clean_t) < 3 or sample.label not in CLASS_LABELS:
            continue
        b_flag = 1 if sample.isBold else 0
        c_flag = 1 if sample.isCenter else 0
        key = (clean_t, sample.label, b_flag, c_flag)
        if key not in seen_keys:
            existing_rows.append({
                "text": clean_t,
                "label": sample.label,
                "is_bold": b_flag,
                "is_center": c_flag,
                "source": "user_feedback",
                "is_perturbed": 0,
            })
            seen_keys.add(key)
            added_samples += 1

        if sample.label != "Paragraf Isi" and (b_flag != 0 or c_flag != 0):
            key_p = (clean_t, sample.label, 0, 0)
            if key_p not in seen_keys:
                existing_rows.append({
                    "text": clean_t,
                    "label": sample.label,
                    "is_bold": 0,
                    "is_center": 0,
                    "source": "user_feedback",
                    "is_perturbed": 1,
                })
                seen_keys.add(key_p)
                added_samples += 1

    with STRUCTURE_CSV_PATH.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(
            f, fieldnames=["text", "label", "is_bold", "is_center", "source", "is_perturbed"]
        )
        writer.writeheader()
        writer.writerows(existing_rows)

    # 2. Optionally append new Indonesian prose paragraphs to Bigram corpus
    if req.corpusParagraphs and BIGRAM_CORPUS_PATH.exists():
        existing_paras = set(
            line.strip()
            for line in BIGRAM_CORPUS_PATH.read_text(encoding="utf-8").splitlines()
            if line.strip()
        )
        new_paras = [
            " ".join(p.split()).strip()
            for p in req.corpusParagraphs
            if len(p.strip()) >= 40 and " ".join(p.split()).strip() not in existing_paras
        ]
        if new_paras:
            with BIGRAM_CORPUS_PATH.open("a", encoding="utf-8") as f:
                for p in new_paras:
                    f.write(p + "\n")

    # 3. Retrain Bigram N-Gram + TF-IDF SVM + re-evaluate + regenerate PNG charts
    try:
        train_ngram()
        svm_summary = train_and_evaluate()
        fresh_checker = LocalSpellChecker()
        spell_summary = evaluate_spell_checker(fresh_checker)
        charts = generate_thesis_charts(svm_summary, spell_summary)

        report = {
            "structure_classification": svm_summary,
            "spell_correction": spell_summary,
            "charts": charts,
        }
        EVAL_REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")

        # 4. Hot-reload models in memory
        svm_pipeline = joblib.load(MODEL_PATH)
        spell_checker = LocalSpellChecker()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Gagal melatih ulang model: {exc}") from exc

    return {
        "ok": True,
        "addedSamples": added_samples,
        "accuracyBefore": accuracy_before,
        "report": report,
    }
