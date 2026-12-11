"""Feature engineering for KTIS document block classification (TF-IDF + XML structural cues)."""
from __future__ import annotations

import math
import re
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin

CLASS_LABELS = [
    "Judul Bab",
    "Sub-bab",
    "Sub-sub-bab",
    "Paragraf Isi",
    "Caption",
    "Daftar Pustaka",
]

RE_BAB = re.compile(r"^(bab\s+[ivx0-9]+\b|daftar\s+pustaka\b)", re.IGNORECASE)
RE_SUB2 = re.compile(r"^\d+\.\d+\s+\S+")
RE_SUB3 = re.compile(r"^\d+\.\d+\.\d+\s+\S+")
RE_CAPTION = re.compile(r"^(gambar|tabel|potongan\s+kode\s+program)\s+\d+[.-]\d+", re.IGNORECASE)
RE_BIB_YEAR = re.compile(r"\(\d{4}[a-z]?\)")


def preprocess_text(text: str) -> str:
    """Case folding and whitespace normalization before TF-IDF vectorization."""
    cleaned = re.sub(r"\s+", " ", str(text or "")).strip().lower()
    return cleaned


class XMLStructureExtractor(BaseEstimator, TransformerMixin):
    """Extract numeric XML layout & structural text features alongside TF-IDF."""

    def fit(self, X, y=None):
        return self

    def transform(self, X):
        if isinstance(X, pd.DataFrame):
            rows = X.to_dict("records")
        else:
            rows = list(X)

        feats = []
        for row in rows:
            text = str(row.get("text", "") or "").strip()
            is_bold = float(int(bool(row.get("is_bold", 0))))
            is_center = float(int(bool(row.get("is_center", 0))))

            words = text.split()
            word_count = len(words)
            char_len = len(text)
            alpha_chars = [ch for ch in text if ch.isalpha()]
            caps_ratio = (
                sum(1 for ch in alpha_chars if ch.isupper()) / max(len(alpha_chars), 1)
            )

            starts_bab = 1.0 if RE_BAB.search(text) else 0.0
            starts_sub2 = 1.0 if (RE_SUB2.search(text) and not RE_SUB3.search(text)) else 0.0
            starts_sub3 = 1.0 if RE_SUB3.search(text) else 0.0
            starts_caption = 1.0 if RE_CAPTION.search(text) else 0.0
            has_bib_year = 1.0 if (RE_BIB_YEAR.search(text) and char_len >= 30) else 0.0
            ends_period = 1.0 if text.endswith(".") else 0.0
            is_short_heading_len = 1.0 if word_count <= 10 else 0.0

            feats.append([
                is_bold,
                is_center,
                math.log1p(word_count),
                math.log1p(char_len),
                caps_ratio,
                starts_bab,
                starts_sub2,
                starts_sub3,
                starts_caption,
                has_bib_year,
                ends_period,
                is_short_heading_len,
            ])

        return np.asarray(feats, dtype=np.float64)
