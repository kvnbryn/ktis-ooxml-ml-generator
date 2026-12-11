"""Local Indonesian Spell Checker: Damerau-Levenshtein + Bigram N-Gram (Laplace) + Morphosyntax + Foreign Italics."""
from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any

import joblib

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
MODELS_DIR = BASE_DIR / "models"

KBBI_PATH = DATA_DIR / "kbbi_words.txt"
TIDAK_BAKU_PATH = DATA_DIR / "kata_tidak_baku.json"
ISTILAH_ASING_PATH = DATA_DIR / "istilah_asing.txt"
NGRAM_MODEL_PATH = MODELS_DIR / "bigram_ngram.joblib"

PASSIVE_VERB_ROOTS = {
    "ambil", "analisis", "atur", "baca", "bagikan", "bahas", "bandingkan", "bangun",
    "bantu", "bedah", "beri", "berikan", "bentuk", "buat", "butuh", "butuhkan", "cari",
    "catat", "cetak", "definisi", "definisikan", "deteksi", "dukung", "ekspor",
    "ekstrak", "ekstraksi", "evaluasi", "gabung", "gabungkan", "ganti", "gunakan",
    "hapus", "hasilkan", "hitung", "implementasikan", "integrasikan", "isi", "izinkan",
    "jalankan", "jelaskan", "kaji", "kembangkan", "kenal", "ketahui", "klasifikasikan",
    "koreksi", "kumpulkan", "lakukan", "laksanakan", "latih", "lengkapi", "lihat",
    "manfaatkan", "masukkan", "miliki", "mulai", "nyatakan", "pakai", "pahami",
    "pantau", "periksa", "perbaiki", "peroleh", "petakan", "proses", "rancang",
    "rekomendasikan", "sajikan", "sarankan", "sebut", "simpan", "simpulkan", "sisipkan",
    "siapkan", "suntik", "suntikkan", "susun", "tambah", "tambahkan", "tampilkan",
    "tandai", "temukan", "tentukan", "terapkan", "terima", "tinjau", "tulis",
    "tuliskan", "tunjukkan", "ubah", "uji", "ukur", "unggah", "unduh", "urutkan",
    "usulkan", "validasi",
}

LOCATIVE_NOUNS = {
    "antara", "atas", "bab", "bawah", "belakang", "berkas", "dalam", "depan",
    "dokumen", "halaman", "kampus", "kantor", "kelas", "layar", "lingkungan",
    "luar", "mana", "memori", "rumah", "samping", "sana", "sekolah", "sini",
    "sistem", "situ", "subbab", "tabel", "tempat", "tengah", "universitas",
    "web", "website", "gambar",
}

KNOWN_ACRONYMS_AND_ALLOW = {
    "unsrat", "ktis", "ooxml", "kbbi", "tfidf", "tf-idf", "svm", "nlp", "ml",
    "ai", "api", "xml", "json", "zip", "docx", "pdf", "html", "css", "js",
    "ts", "ui", "ux", "sus", "orm", "sql", "sqlite", "apa", "ecma", "iso",
    "iec", "s1", "tp", "tn", "fp", "fn", "lstm", "npm", "prisma", "react",
    "nextjs", "fastapi", "uvicorn", "scikit", "joblib", "jszip", "xmldom",
    "kevin", "bryan", "kalengkongan", "manado", "yaulie", "rindengan",
    "alwin", "sambul", "virginia", "tulenan", "liany", "hendratta",
    "indonesia", "ratulangi", "sam",
}

CONFUSABLE_REAL_WORDS = {
    "kata": ["kota"],
    "kota": ["kata"],
    "data": ["rata"],
    "rata": ["data"],
    "baku": ["buku"],
    "buku": ["baku"],
    "dari": ["diri"],
    "diri": ["dari"],
    "bisa": ["biasa"],
    "salah": ["salin"],
    "tulis": ["tulus"],
    "tulus": ["tulis"],
    "ajar": ["agar"],
    "lama": ["lima"],
    "hari": ["hati"],
    "satu": ["situ"],
}

WORD_SPAN_RE = re.compile(r"\b[A-Za-zÀ-ÖØ-öø-ÿ]+(?:-[A-Za-zÀ-ÖØ-öø-ÿ]+)?\b")


def damerau_levenshtein(a: str, b: str) -> int:
    """Optimal String Alignment / Damerau-Levenshtein distance matching Eq. (3.3)."""
    la, lb = len(a), len(b)
    if a == b:
        return 0
    if la == 0:
        return lb
    if lb == 0:
        return la

    d = [[0] * (lb + 1) for _ in range(la + 1)]
    for i in range(la + 1):
        d[i][0] = i
    for j in range(lb + 1):
        d[0][j] = j

    for i in range(1, la + 1):
        for j in range(1, lb + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            best = min(
                d[i - 1][j] + 1,      # deletion
                d[i][j - 1] + 1,      # insertion
                d[i - 1][j - 1] + cost,  # substitution
            )
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                best = min(best, d[i - 2][j - 2] + 1)  # transposition
            d[i][j] = best
    return d[la][lb]


def match_case(source: str, target: str) -> str:
    if source.isupper():
        return target.upper()
    if source[:1].isupper():
        return target[:1].upper() + target[1:]
    return target


class LocalSpellChecker:
    """Hybrid local Indonesian spell checker with Bigram N-Gram ranking."""

    def __init__(self, ngram_path: Path = NGRAM_MODEL_PATH):
        self.kbbi_words: set[str] = set()
        self.tidak_baku: dict[str, str] = {}
        self.foreign_single: set[str] = set()
        self.foreign_phrases: list[str] = []
        self.by_length: dict[int, list[str]] = {}

        if ngram_path.exists():
            payload = joblib.load(ngram_path)
            self.unigram = payload["unigram_counts"]
            self.bigram = payload["bigram_counts"]
            self.vocab_size = max(int(payload["vocab_size"]), 1)
        else:
            self.unigram = {}
            self.bigram = {}
            self.vocab_size = 1

        self.load_dictionaries()

    def load_dictionaries(
        self,
        extra_kbbi: list[str] | None = None,
        extra_tidak_baku: dict[str, str] | None = None,
        extra_foreign: list[str] | None = None,
    ) -> None:
        kbbi = {
            w.strip().lower()
            for w in KBBI_PATH.read_text(encoding="utf-8").splitlines()
            if w.strip()
        } if KBBI_PATH.exists() else set()
        if extra_kbbi:
            kbbi.update(w.strip().lower() for w in extra_kbbi if w.strip())

        tb = json.loads(TIDAK_BAKU_PATH.read_text(encoding="utf-8")) if TIDAK_BAKU_PATH.exists() else {}
        if extra_tidak_baku:
            tb.update({k.strip().lower(): v.strip().lower() for k, v in extra_tidak_baku.items()})

        asing_raw = {
            w.strip().lower()
            for w in ISTILAH_ASING_PATH.read_text(encoding="utf-8").splitlines()
            if w.strip()
        } if ISTILAH_ASING_PATH.exists() else set()
        if extra_foreign:
            asing_raw.update(w.strip().lower() for w in extra_foreign if w.strip())

        self.kbbi_words = kbbi - set(tb.keys())
        self.tidak_baku = tb
        self.foreign_phrases = sorted([w for w in asing_raw if " " in w], key=len, reverse=True)
        self.foreign_single = {w for w in asing_raw if " " not in w}

        by_len: dict[int, list[str]] = {}
        for w in sorted(self.kbbi_words):
            by_len.setdefault(len(w), []).append(w)
        self.by_length = by_len

    def bigram_prob(self, prev_word: str, word: str) -> float:
        """Laplace-smoothed Bigram probability matching Eq. (3.4)."""
        c_prev = self.unigram.get(prev_word, 0)
        c_pair = self.bigram.get((prev_word, word), 0)
        return (c_pair + 1.0) / (c_prev + self.vocab_size)

    def rank_candidates(self, word: str, prev_word: str, next_word: str) -> tuple[str | None, list[dict[str, Any]]]:
        max_dist = 1 if len(word) <= 6 else 2
        candidates: list[tuple[int, float, str]] = []
        target_len = len(word)
        for cand_len in range(max(2, target_len - max_dist), target_len + max_dist + 1):
            for cand in self.by_length.get(cand_len, []):
                if abs(len(cand) - target_len) > max_dist:
                    continue
                dist = damerau_levenshtein(word, cand)
                if dist == 0 or dist > max_dist:
                    continue
                # For edit distance 2, require matching initial char & strong corpus usage to prevent wild false edits
                if dist == 2 and (cand[0] != word[0] or self.unigram.get(cand, 0) < 4):
                    continue
                p_left = self.bigram_prob(prev_word, cand)
                p_right = self.bigram_prob(cand, next_word) if next_word else 1.0 / self.vocab_size
                freq_bonus = math.log1p(self.unigram.get(cand, 0))
                score = (-dist * 10.0) + math.log(p_left) + 0.5 * math.log(p_right) + 0.25 * freq_bonus
                candidates.append((dist, -score, cand, round(p_left, 6)))  # type: ignore[misc]

        if not candidates:
            return None, []
        candidates.sort(key=lambda x: (x[0], x[1]))
        top = [
            {"word": c[2], "distance": c[0], "bigramProb": c[3]}
            for c in candidates[:5]
        ]
        return top[0]["word"], top

    def check_block(self, text: str, block_index: int = 0, already_italic_words: set[str] | None = None) -> list[dict[str, Any]]:
        if not text or not text.strip():
            return []

        already_italic = already_italic_words or set()
        suggestions: list[dict[str, Any]] = []
        covered_spans: list[tuple[int, int]] = []

        def overlaps(s: int, e: int) -> bool:
            return any(not (e <= cs or s >= ce) for cs, ce in covered_spans)

        # 1. Morphosyntactic 'di <verb>' separation errors -> combine into 'di<verb>'
        for m in re.finditer(r"\b(di)\s+([A-Za-z]+)\b", text, flags=re.IGNORECASE):
            verb_low = m.group(2).lower()
            if verb_low in PASSIVE_VERB_ROOTS:
                orig = m.group(0)
                fixed = match_case(m.group(1), "di") + verb_low
                suggestions.append({
                    "blockIndex": block_index,
                    "type": "MORFOSINTAKSIS",
                    "original": orig,
                    "suggestion": fixed,
                    "start": m.start(),
                    "end": m.end(),
                    "reason": "Imbuhan pasif 'di-' ditulis serangkai dengan kata kerja.",
                    "confidence": 0.96,
                    "candidates": [{"word": fixed, "distance": 1, "bigramProb": 0.0}],
                })
                covered_spans.append((m.start(), m.end()))

        # 2. Morphosyntactic merged 'di<place>' -> split into 'di <place>'
        for m in re.finditer(r"\b(di)([a-z]{3,})\b", text, flags=re.IGNORECASE):
            if overlaps(m.start(), m.end()):
                continue
            noun_low = m.group(2).lower()
            if noun_low in LOCATIVE_NOUNS:
                orig = m.group(0)
                fixed = f"{match_case(m.group(1), 'di')} {noun_low}"
                suggestions.append({
                    "blockIndex": block_index,
                    "type": "MORFOSINTAKSIS",
                    "original": orig,
                    "suggestion": fixed,
                    "start": m.start(),
                    "end": m.end(),
                    "reason": "Kata depan 'di' penunjuk tempat/arah ditulis terpisah.",
                    "confidence": 0.95,
                    "candidates": [{"word": fixed, "distance": 1, "bigramProb": 0.0}],
                })
                covered_spans.append((m.start(), m.end()))

        # 3. Multi-word foreign phrases (for <w:i/> italicization)
        lower_text = text.lower()
        for phrase in self.foreign_phrases:
            for m in re.finditer(rf"\b{re.escape(phrase)}\b", lower_text):
                if overlaps(m.start(), m.end()):
                    continue
                orig = text[m.start():m.end()]
                if phrase not in already_italic:
                    suggestions.append({
                        "blockIndex": block_index,
                        "type": "ISTILAH_ASING",
                        "original": orig,
                        "suggestion": orig,
                        "start": m.start(),
                        "end": m.end(),
                        "reason": "Istilah bahasa asing wajib dicetak miring (<w:i/>) sesuai standar KTIS.",
                        "confidence": 0.98,
                        "candidates": [],
                    })
                covered_spans.append((m.start(), m.end()))

        # 4. Token-level checks: Tidak Baku, Single Foreign Word, and Typo (Damerau-Levenshtein + Bigram)
        matches = list(WORD_SPAN_RE.finditer(text))
        tokens_low = [m.group(0).lower() for m in matches]

        for idx, m in enumerate(matches):
            if overlaps(m.start(), m.end()):
                continue
            raw_tok = m.group(0)
            low_tok = raw_tok.lower()

            # Skip short tokens, XML/code paths, acronyms, hyphenated compounds where both parts are known
            if len(low_tok) <= 2 or low_tok in KNOWN_ACRONYMS_AND_ALLOW:
                continue
            if raw_tok.isupper() and len(raw_tok) <= 8:
                continue
            # Skip likely URLs, domains, file paths, or code identifiers
            after_char = text[m.end():m.end() + 1]
            before_char = text[max(0, m.start() - 1):m.start()]
            if before_char in (".", "/", "<", "@", "_") or after_char in ("/", "(", "@", "_"):
                continue

            if low_tok in self.tidak_baku:
                fixed = match_case(raw_tok, self.tidak_baku[low_tok])
                suggestions.append({
                    "blockIndex": block_index,
                    "type": "TIDAK_BAKU",
                    "original": raw_tok,
                    "suggestion": fixed,
                    "start": m.start(),
                    "end": m.end(),
                    "reason": f"Kata tidak baku menurut KBBI; bentuk bakunya '{fixed}'.",
                    "confidence": 0.97,
                    "candidates": [{"word": fixed, "distance": damerau_levenshtein(low_tok, fixed.lower()), "bigramProb": 0.0}],
                })
                covered_spans.append((m.start(), m.end()))
                continue

            if low_tok in self.foreign_single:
                if low_tok not in already_italic:
                    suggestions.append({
                        "blockIndex": block_index,
                        "type": "ISTILAH_ASING",
                        "original": raw_tok,
                        "suggestion": raw_tok,
                        "start": m.start(),
                        "end": m.end(),
                        "reason": "Istilah bahasa asing wajib dicetak miring (<w:i/>) sesuai standar KTIS.",
                        "confidence": 0.95,
                        "candidates": [],
                    })
                covered_spans.append((m.start(), m.end()))
                continue

            # Ignore Capitalized Proper Nouns mid-sentence (names, institutions)
            if idx > 0 and raw_tok[0].isupper() and not text[max(0, m.start() - 2):m.start()].endswith(". "):
                continue

            prev_word = tokens_low[idx - 1] if idx > 0 else "<s>"
            next_word = tokens_low[idx + 1] if idx + 1 < len(tokens_low) else "</s>"

            # Check Real-Word Error via Bigram N-Gram context likelihood on confusable pairs
            if low_tok in CONFUSABLE_REAL_WORDS:
                p_orig = self.bigram_prob(prev_word, low_tok) * self.bigram_prob(low_tok, next_word)
                best_alt = None
                best_alt_prob = p_orig
                for alt in CONFUSABLE_REAL_WORDS[low_tok]:
                    if (self.bigram.get((prev_word, alt), 0) >= 2 or self.bigram.get((alt, next_word), 0) >= 2):
                        p_alt = self.bigram_prob(prev_word, alt) * self.bigram_prob(alt, next_word)
                        if p_alt > p_orig * 6.0 and p_alt > best_alt_prob:
                            best_alt = alt
                            best_alt_prob = p_alt
                if best_alt:
                    fixed = match_case(raw_tok, best_alt)
                    suggestions.append({
                        "blockIndex": block_index,
                        "type": "REAL_WORD_ERROR",
                        "original": raw_tok,
                        "suggestion": fixed,
                        "start": m.start(),
                        "end": m.end(),
                        "reason": (
                            f"Kata '{raw_tok}' baku secara terpisah, namun konteks Bigram N-Gram "
                            f"merekomendasikan '{fixed}'."
                        ),
                        "confidence": 0.84,
                        "candidates": [{"word": fixed, "distance": 1, "bigramProb": round(self.bigram_prob(prev_word, best_alt), 6)}],
                    })
                    covered_spans.append((m.start(), m.end()))
                    continue

            # Valid in KBBI? Also accept hyphenated reduplication if root is in KBBI (e.g. kata-kata)
            if low_tok in self.kbbi_words:
                continue
            if "-" in low_tok and all(part in self.kbbi_words or part in self.foreign_single for part in low_tok.split("-")):
                continue
            best_cand, top_cands = self.rank_candidates(low_tok, prev_word, next_word)
            if best_cand:
                fixed = match_case(raw_tok, best_cand)
                best_dist = top_cands[0]["distance"]
                conf = 0.91 if best_dist == 1 else 0.78
                suggestions.append({
                    "blockIndex": block_index,
                    "type": "TYPO",
                    "original": raw_tok,
                    "suggestion": fixed,
                    "start": m.start(),
                    "end": m.end(),
                    "reason": (
                        f"Tidak ditemukan di kamus KBBI; saran Damerau-Levenshtein (jarak={best_dist}) "
                        f"+ probabilitas konteks Bigram N-Gram."
                    ),
                    "confidence": conf,
                    "candidates": top_cands,
                })
                covered_spans.append((m.start(), m.end()))

        suggestions.sort(key=lambda s: s["start"])
        return suggestions
