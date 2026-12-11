"""Train Bigram N-Gram statistical language model from Indonesian thesis corpus (with held-out test set)."""
from __future__ import annotations

import random
import re
from collections import Counter
from pathlib import Path

import joblib

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

CORPUS_PATH = DATA_DIR / "bigram_corpus.txt"
TEST_CORPUS_PATH = DATA_DIR / "ngram_test_corpus.txt"
MODEL_OUT = MODELS_DIR / "bigram_ngram.joblib"

SENTENCE_SPLIT_RE = re.compile(r"[.!?]+")
TOKEN_RE = re.compile(r"[a-z]+(?:-[a-z]+)?")


def tokenize_sentences(paragraphs: list[str]) -> list[list[str]]:
    sentences: list[list[str]] = []
    for para in paragraphs:
        for sent in SENTENCE_SPLIT_RE.split(para):
            toks = TOKEN_RE.findall(sent.lower())
            if len(toks) >= 3:
                sentences.append(["<s>"] + toks + ["</s>"])
    return sentences


def train_ngram() -> dict:
    paragraphs = [
        line.strip()
        for line in CORPUS_PATH.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    shuffled = list(paragraphs)
    random.Random(42).shuffle(shuffled)

    split_at = int(len(shuffled) * 0.85)
    train_paras = shuffled[:split_at]
    test_paras = shuffled[split_at:]

    TEST_CORPUS_PATH.write_text("\n".join(test_paras) + "\n", encoding="utf-8")

    train_sents = tokenize_sentences(train_paras)
    unigram_counts: Counter[str] = Counter()
    bigram_counts: Counter[tuple[str, str]] = Counter()
    vocab: set[str] = set()

    for toks in train_sents:
        for i, tok in enumerate(toks):
            unigram_counts[tok] += 1
            if tok not in ("<s>", "</s>"):
                vocab.add(tok)
            if i > 0:
                bigram_counts[(toks[i - 1], tok)] += 1

    model_payload = {
        "unigram_counts": dict(unigram_counts),
        "bigram_counts": dict(bigram_counts),
        "vocab_size": len(vocab),
        "total_tokens": sum(unigram_counts.values()),
        "train_paragraphs": len(train_paras),
        "test_paragraphs": len(test_paras),
        "train_sentences": len(train_sents),
    }
    joblib.dump(model_payload, MODEL_OUT)
    print(
        f"Bigram N-Gram saved -> {MODEL_OUT} | "
        f"train_sents={len(train_sents)} | V={len(vocab)} | bigrams={len(bigram_counts)} | "
        f"held_out_paras={len(test_paras)}"
    )
    return model_payload


if __name__ == "__main__":
    train_ngram()
