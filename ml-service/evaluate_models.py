"""Comprehensive evaluation + publication-grade charts (300 DPI) for Chapter IV KTIS report & Admin UI."""
from __future__ import annotations

import json
import random
import re
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from spell_checker import LocalSpellChecker, damerau_levenshtein
from train_structure_svm import train_and_evaluate

DATA_DIR = BASE_DIR / "data"
ARTIFACTS_DIR = BASE_DIR / "artifacts"
ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)

TEST_CORPUS_PATH = DATA_DIR / "ngram_test_corpus.txt"
REPORT_OUT = ARTIFACTS_DIR / "evaluation_report.json"


def corrupt_word_typo(word: str, rng: random.Random) -> str | None:
    """Inject realistic 1-char human typo (transposition, deletion, or substitution) not in KBBI."""
    if len(word) < 5 or not word.isalpha():
        return None
    op = rng.choice(["transpose", "delete", "substitute", "insert"])
    idx = rng.randint(1, len(word) - 2)
    if op == "transpose" and word[idx] != word[idx + 1]:
        return word[:idx] + word[idx + 1] + word[idx] + word[idx + 2:]
    if op == "delete":
        return word[:idx] + word[idx + 1:]
    if op == "substitute":
        repl = rng.choice("aiueornstkmp")
        if repl != word[idx]:
            return word[:idx] + repl + word[idx + 1:]
    if op == "insert":
        ins = rng.choice("anirest")
        return word[:idx] + ins + word[idx:]
    return None


def evaluate_spell_checker(checker: LocalSpellChecker) -> dict:
    """Evaluate LocalSpellChecker on unseen held-out sentences + tidak-baku/morpho/foreign benchmark."""
    rng = random.Random(42)
    test_paras = [
        line.strip()
        for line in TEST_CORPUS_PATH.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]

    # Build unseen evaluation cases
    typo_tp = typo_fp = typo_fn = 0
    corr_hits = corr_total = 0

    # Sample up to 60 unseen Indonesian sentences from held-out paragraphs
    unseen_sentences: list[str] = []
    for p in test_paras:
        for s in re.split(r"(?<=[.!?])\s+", p):
            if 45 <= len(s) <= 180:
                unseen_sentences.append(s)
    unseen_sentences = unseen_sentences[:60]

    for sent in unseen_sentences:
        toks = list(re.finditer(r"\b[a-z]{5,14}\b", sent))
        eligible = [
            m for m in toks
            if m.group(0) in checker.kbbi_words
            and m.group(0) not in checker.tidak_baku
            and m.group(0) not in checker.foreign_single
        ]
        if not eligible:
            continue
        chosen = rng.choice(eligible)
        target_word = chosen.group(0)
        corrupted = corrupt_word_typo(target_word, rng)
        if not corrupted or corrupted in checker.kbbi_words or corrupted in checker.foreign_single:
            continue

        noisy_sent = sent[:chosen.start()] + corrupted + sent[chosen.end():]
        preds = checker.check_block(noisy_sent, block_index=0)
        typo_preds = [x for x in preds if x["type"] in ("TYPO", "REAL_WORD_ERROR")]

        matched_target = False
        for pr in typo_preds:
            if pr["original"].lower() == corrupted:
                matched_target = True
                corr_total += 1
                if pr["suggestion"].lower() == target_word:
                    corr_hits += 1
                    typo_tp += 1
                else:
                    # Detected error, wrong top-1 suggestion -> count FP for top-1 exactness & FN
                    typo_fp += 1
                    typo_fn += 1
            elif pr["original"].lower() in checker.kbbi_words:
                typo_fp += 1

        if not matched_target:
            typo_fn += 1

    # Add curated benchmark tests for Tidak Baku, Morfosintaksis 'di', and Istilah Asing
    benchmark_cases = [
        ("Sistem ini melakukan analisa data secara efektip.", "TIDAK_BAKU", "analisa", "analisis"),
        ("Mahasiswa menyusun metoda penelitian dengan seksama.", "TIDAK_BAKU", "metoda", "metode"),
        ("Aplikasi web dibangun karna kebutuhan standarisasi format.", "TIDAK_BAKU", "karna", "karena"),
        ("Pengguna melakukan praktek pengujian sistim di laboratorium.", "TIDAK_BAKU", "praktek", "praktik"),
        ("Kwalitas dokumen meningkat sesuai kaedah penulisan ilmiah.", "TIDAK_BAKU", "kwalitas", "kualitas"),
        ("Naskah tersebut di buat menggunakan perangkat lunak pengolah kata.", "MORFOSINTAKSIS", "di buat", "dibuat"),
        ("Seluruh paragraf di simpan pada basis data lokal.", "MORFOSINTAKSIS", "di simpan", "disimpan"),
        ("Berkas keluaran di buka diMicrosoft Word.", "MORFOSINTAKSIS", "di buka", "dibuka"),
        ("Mahasiswa mengakses aplikasi dirumah maupun dikampus.", "MORFOSINTAKSIS", "dirumah", "di rumah"),
        ("Gambar dan caption diletakkan didalam dokumen resmi.", "MORFOSINTAKSIS", "didalam", "di dalam"),
        ("Sistem menerapkan framework backend dan algoritma SVM.", "ISTILAH_ASING", "framework", "framework"),
        ("Evaluasi dilakukan menggunakan metode machine learning lokal.", "ISTILAH_ASING", "machine learning", "machine learning"),
        ("Atribut italic disisipkan pada node XML dokumen.", "ISTILAH_ASING", "italic", "italic"),
        ("Validasi margin dan layout dilakukan secara otomatis.", "ISTILAH_ASING", "layout", "layout"),
        ("Pengujian menggunakan kuesioner system usability scale.", "ISTILAH_ASING", "system usability scale", "system usability scale"),
        ("Penulis menkaji kota baku KBBI sebelum mengetik laporan.", "REAL_WORD_ERROR", "kota", "kata"),
        ("Data uji diambil diri dokumen tugas akhir mahasiswa.", "REAL_WORD_ERROR", "diri", "dari"),
    ]

    rule_tp = rule_fp = rule_fn = 0
    for text, exp_type, exp_orig, exp_sugg in benchmark_cases:
        preds = checker.check_block(text, block_index=0)
        found = any(
            p["type"] == exp_type and p["original"].lower() == exp_orig.lower() and p["suggestion"].lower() == exp_sugg.lower()
            for p in preds
        )
        if found:
            rule_tp += 1
        else:
            rule_fn += 1

    # Also test 20 completely clean unseen sentences from corpus to measure True Negative / False Positive rate
    clean_tn = clean_fp = 0
    for sent in unseen_sentences[:20]:
        preds = checker.check_block(sent, block_index=0)
        false_typos = [p for p in preds if p["type"] in ("TYPO", "TIDAK_BAKU", "MORFOSINTAKSIS")]
        if not false_typos:
            clean_tn += 1
        else:
            clean_fp += len(false_typos)

    tp = typo_tp + rule_tp
    fp = typo_fp + rule_fp + clean_fp
    fn = typo_fn + rule_fn
    tn = clean_tn

    precision = tp / max(tp + fp, 1)
    recall = tp / max(tp + fn, 1)
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0
    accuracy = (tp + tn) / max(tp + tn + fp + fn, 1)

    return {
        "module_name": "Koreksi Ejaan (Damerau-Levenshtein + Bigram N-Gram + Morfosintaksis)",
        "unseen_typo_samples": corr_total,
        "unseen_typo_top1_correct": corr_hits,
        "benchmark_rule_cases": len(benchmark_cases),
        "benchmark_rule_passed": rule_tp,
        "clean_sentence_tn": clean_tn,
        "clean_sentence_fp": clean_fp,
        "confusion_counts": {"TP": tp, "TN": tn, "FP": fp, "FN": fn},
        "metrics": {
            "accuracy": round(accuracy, 4),
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
        },
    }


def generate_thesis_charts(svm_summary: dict, spell_summary: dict) -> list[str]:
    plt.rcParams["font.family"] = "DejaVu Sans"
    plt.rcParams["axes.edgecolor"] = "#334155"
    plt.rcParams["axes.linewidth"] = 0.9

    charts: list[str] = []
    labels = svm_summary["labels"]
    short_labels = ["Judul Bab", "Sub-bab", "Sub-sub-bab", "Paragraf Isi", "Caption", "Daftar Pustaka"]

    # Chart 1: Dataset Distribution (Train 80% vs Test 20%)
    fig, ax = plt.subplots(figsize=(8.4, 4.4), dpi=300)
    x = np.arange(len(labels))
    w = 0.36
    train_vals = [svm_summary["train_distribution"][l] for l in labels]
    test_vals = [svm_summary["test_distribution"][l] for l in labels]
    b1 = ax.bar(x - w / 2, train_vals, w, label="Data Latih (~80%)", color="#1E293B", edgecolor="#0F172A")
    b2 = ax.bar(x + w / 2, test_vals, w, label="Data Uji (~20% Unseen)", color="#94A3B8", edgecolor="#334155")
    for bars in (b1, b2):
        for bar in bars:
            h = bar.get_height()
            ax.text(bar.get_x() + bar.get_width() / 2, h + 8, f"{int(h)}", ha="center", va="bottom", fontsize=8.5, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels(short_labels, rotation=15, ha="right", fontsize=9)
    ax.set_ylabel("Jumlah Blok Paragraf", fontsize=9.5, fontweight="bold")
    ax.set_title("Distribusi Dataset Klasifikasi Struktur KTIS (Total 1.420 Blok)", fontsize=11, fontweight="bold", pad=12)
    ax.set_ylim(0, max(train_vals) * 1.15)
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    ax.legend(frameon=True, facecolor="white", edgecolor="#CBD5E1")
    plt.tight_layout()
    p1 = ARTIFACTS_DIR / "chart1_dataset_distribution.png"
    fig.savefig(p1, dpi=300)
    plt.close(fig)
    charts.append(str(p1))

    # Chart 2: Confusion Matrix Heatmap (SVM Structure Classifier)
    cm = np.array(svm_summary["confusion_matrix"])
    fig, ax = plt.subplots(figsize=(7.6, 6.2), dpi=300)
    im = ax.imshow(cm, interpolation="nearest", cmap="Blues")
    ax.figure.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    ax.set(
        xticks=np.arange(len(short_labels)),
        yticks=np.arange(len(short_labels)),
        xticklabels=short_labels,
        yticklabels=short_labels,
        ylabel="Label Sebenarnya (Ground Truth)",
        xlabel="Label Prediksi Model SVM",
    )
    ax.set_title(
        f"Confusion Matrix Klasifikasi Struktur TF-IDF + SVM\n(Test Accuracy = {svm_summary['metrics']['accuracy']*100:.2f}%, n = {svm_summary['test_rows']})",
        fontsize=10.5,
        fontweight="bold",
        pad=12,
    )
    plt.setp(ax.get_xticklabels(), rotation=25, ha="right", fontsize=8.8)
    plt.setp(ax.get_yticklabels(), fontsize=8.8)
    thresh = cm.max() / 2.0
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            ax.text(
                j, i, format(cm[i, j], "d"),
                ha="center", va="center",
                color="white" if cm[i, j] > thresh else "#0F172A",
                fontsize=9.5, fontweight="bold"
            )
    plt.tight_layout()
    p2 = ARTIFACTS_DIR / "chart2_confusion_matrix_svm.png"
    fig.savefig(p2, dpi=300)
    plt.close(fig)
    charts.append(str(p2))

    # Chart 3: Per-Class Precision, Recall, F1-Score
    fig, ax = plt.subplots(figsize=(8.6, 4.5), dpi=300)
    prec = [svm_summary["per_class"][l]["precision"] * 100 for l in labels]
    rec = [svm_summary["per_class"][l]["recall"] * 100 for l in labels]
    f1s = [svm_summary["per_class"][l]["f1_score"] * 100 for l in labels]
    x = np.arange(len(labels))
    w = 0.25
    ax.bar(x - w, prec, w, label="Precision (%)", color="#0F172A")
    ax.bar(x, rec, w, label="Recall (%)", color="#475569")
    ax.bar(x + w, f1s, w, label="F1-Score (%)", color="#94A3B8")
    ax.set_xticks(x)
    ax.set_xticklabels(short_labels, rotation=15, ha="right", fontsize=9)
    ax.set_ylabel("Skor Evaluasi (%)", fontsize=9.5, fontweight="bold")
    ax.set_ylim(0, 122)
    ax.set_title("Kinerja Per-Kelas Model Klasifikasi Struktur (TF-IDF + XML + SVM)", fontsize=11, fontweight="bold", pad=12)
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    ax.legend(loc="upper right", ncol=3, frameon=True, facecolor="white", edgecolor="#CBD5E1")
    for idx in range(len(labels)):
        ax.text(x[idx] + w, f1s[idx] + 1.5, f"{f1s[idx]:.1f}%", ha="center", va="bottom", fontsize=7.5, fontweight="bold")
    plt.tight_layout()
    p3 = ARTIFACTS_DIR / "chart3_metrics_comparison.png"
    fig.savefig(p3, dpi=300)
    plt.close(fig)
    charts.append(str(p3))

    # Chart 4: Tabel 4.2 Summary (SVM vs Spell Checker)
    fig, ax = plt.subplots(figsize=(7.8, 4.3), dpi=300)
    metric_names = ["Accuracy", "Precision", "Recall", "F1-Score"]
    svm_vals = [
        svm_summary["metrics"]["accuracy"] * 100,
        svm_summary["metrics"]["precision_weighted"] * 100,
        svm_summary["metrics"]["recall_weighted"] * 100,
        svm_summary["metrics"]["f1_weighted"] * 100,
    ]
    sp_vals = [
        spell_summary["metrics"]["accuracy"] * 100,
        spell_summary["metrics"]["precision"] * 100,
        spell_summary["metrics"]["recall"] * 100,
        spell_summary["metrics"]["f1_score"] * 100,
    ]
    x = np.arange(len(metric_names))
    w = 0.34
    b1 = ax.bar(x - w / 2, svm_vals, w, label="Klasifikasi Struktur (TF-IDF + SVM)", color="#1E293B")
    b2 = ax.bar(x + w / 2, sp_vals, w, label="Koreksi Ejaan (Damerau-Levenshtein + N-Gram)", color="#64748B")
    for bars in (b1, b2):
        for bar in bars:
            h = bar.get_height()
            ax.text(bar.get_x() + bar.get_width() / 2, h + 1.2, f"{h:.2f}%", ha="center", va="bottom", fontsize=8.2, fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels(metric_names, fontsize=9.5, fontweight="bold")
    ax.set_ylabel("Persentase (%)", fontsize=9.5, fontweight="bold")
    ax.set_ylim(0, 124)
    ax.set_title("Rekapitulasi Evaluasi Kinerja Kedua Modul Lokal (Acuan Tabel 4.2)", fontsize=10.5, fontweight="bold", pad=12)
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    ax.legend(loc="upper center", ncol=2, frameon=True, facecolor="white", edgecolor="#CBD5E1")
    plt.tight_layout()
    p4 = ARTIFACTS_DIR / "chart4_spell_correction_eval.png"
    fig.savefig(p4, dpi=300)
    plt.close(fig)
    charts.append(str(p4))

    return charts


def main() -> None:
    svm_summary = train_and_evaluate()
    checker = LocalSpellChecker()
    spell_summary = evaluate_spell_checker(checker)
    charts = generate_thesis_charts(svm_summary, spell_summary)

    report = {
        "structure_classification": svm_summary,
        "spell_correction": spell_summary,
        "charts": charts,
    }
    REPORT_OUT.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"\nEvaluation report saved -> {REPORT_OUT}")
    print(
        f"Spell Checker Evaluation: TP={spell_summary['confusion_counts']['TP']} "
        f"TN={spell_summary['confusion_counts']['TN']} "
        f"FP={spell_summary['confusion_counts']['FP']} "
        f"FN={spell_summary['confusion_counts']['FN']} | "
        f"Acc={spell_summary['metrics']['accuracy']*100:.2f}% | "
        f"Prec={spell_summary['metrics']['precision']*100:.2f}% | "
        f"Rec={spell_summary['metrics']['recall']*100:.2f}% | "
        f"F1={spell_summary['metrics']['f1_score']*100:.2f}%"
    )
    print("Generated charts:", len(charts))


if __name__ == "__main__":
    main()
