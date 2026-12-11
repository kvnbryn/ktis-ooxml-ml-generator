"""Build labeled KTIS structure dataset, Bigram N-Gram corpus, and KBBI vocabulary from real thesis sources."""
from __future__ import annotations

import csv
import json
import re
from collections import Counter
from pathlib import Path

import docx
import fitz

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = Path(__file__).resolve().parents[1] / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

LAPORAN_DOCX = ROOT_DIR / "outputs" / "Laporan_KTIS_Kevin_Kalengkongan.docx"
TEMPLATE_DOCX = ROOT_DIR / "storage" / "templates" / "KTIS_MSW_A4.docx"
REF_PDF = Path(
    r"C:\Users\kvnbr\.gemini\antigravity\brain\98f85179-9490-4500-bb7b-9dc9f1a9ddc2\.user_uploaded\media_1796202527487_46ea7b89.pdf"
)

TIDAK_BAKU_PATH = DATA_DIR / "kata_tidak_baku.json"
ISTILAH_ASING_PATH = DATA_DIR / "istilah_asing.txt"
OUT_CSV = DATA_DIR / "structure_dataset.csv"
OUT_CORPUS = DATA_DIR / "bigram_corpus.txt"
OUT_KBBI = DATA_DIR / "kbbi_words.txt"

STYLE_CLASS_MAP = {
    "Heading 1": "Judul Bab",
    "heading 1": "Judul Bab",
    "Heading1": "Judul Bab",
    "Heading 1 Backmatter TOC": "Judul Bab",
    "Heading 2": "Sub-bab",
    "heading 2": "Sub-bab",
    "Heading2": "Sub-bab",
    "Heading 3": "Sub-sub-bab",
    "heading 3": "Sub-sub-bab",
    "Heading3": "Sub-sub-bab",
    "Text (Content)": "Paragraf Isi",
    "TextContent": "Paragraf Isi",
    "List Paragraph": "Paragraf Isi",
    "Table Caption": "Caption",
    "TableCaption": "Caption",
    "Figure Caption": "Caption",
    "FigureCaption": "Caption",
    "Listing Caption": "Caption",
    "ListingCaption": "Caption",
}

CORE_ID_VOCAB = {
    # Kata hubung, preposisi, pronomina, kata tugas baku
    "adalah", "adapun", "agar", "akan", "akhir", "akhirnya", "akibat", "akses", "aktif",
    "akurasi", "alat", "algoritma", "alur", "analisis", "andal", "angka", "antar",
    "antara", "antarmuka", "apa", "apabila", "aplikasi", "arab", "arah", "arsip",
    "arsitektur", "artikel", "asli", "aspek", "atas", "atau", "atribut", "aturan",
    "autentikasi", "awal", "bab", "baca", "bagian", "bagaimana", "bahan", "bahasa",
    "bahwa", "baik", "baku", "banyak", "baris", "baru", "batas", "batasan", "bawah",
    "beberapa", "bekerja", "belakang", "belum", "benar", "bentuk", "berada", "beragam",
    "berarti", "berasal", "berbasis", "berbeda", "berdekatan", "berdasarkan", "berfokus",
    "bergantung", "berhasil", "berikut", "berisi", "berjalan", "berjumlah", "berkas",
    "berkaitan", "berkembang", "berlaku", "berperan", "bersama", "berurutan", "besar",
    "beserta", "biaya", "bidang", "bila", "bimbingan", "blok", "bobot", "buatan",
    "bukan", "buku", "butuh", "cara", "cari", "catat", "catatan", "cegah", "celah",
    "cepat", "cetak", "ciri", "cocok", "contoh", "cukup", "dalam", "dampak", "dan",
    "dapat", "dari", "dasar", "data", "daya", "definisi", "dekat", "demi", "dengan",
    "depan", "deteksi", "di", "diagram", "diambil", "dianalisis", "diatur", "dibagi",
    "dibandingkan", "dibangun", "dibahas", "diberi", "diberikan", "dibentuk", "dibuat",
    "dibutuhkan", "dicapai", "dicatat", "dicetak", "didefinisikan", "dideteksi",
    "didukung", "diekstrak", "diekstraksi", "dievaluasi", "digabungkan", "diganti",
    "digunakan", "dihapus", "diharapkan", "dihasilkan", "dihitung", "diimplementasikan",
    "diintegrasikan", "diisi", "diizinkan", "dijalankan", "dijelaskan", "dikembangkan",
    "dikenal", "diketahui", "diklasifikasikan", "dikoreksi", "dikumpulkan", "dilakukan",
    "dilaksanakan", "dilatih", "dilengkapi", "dilihat", "dimanfaatkan", "dimasukkan",
    "dimiliki", "dimulai", "dinyatakan", "dipakai", "dipahami", "dipantau", "diproses",
    "dirancang", "direkomendasikan", "disajikan", "disarankan", "disebut", "disimpan",
    "disimpulkan", "disisipkan", "disiapkan", "disusun", "disuntikkan", "ditambah",
    "ditambahkan", "ditandai", "ditampilkan", "ditarik", "ditetapkan", "ditemukan",
    "ditentukan", "diterapkan", "diteliti", "ditingkatkan", "ditinjau", "dituliskan",
    "ditunjukkan", "diubah", "diuji", "diukur", "diunggah", "diurutkan", "diusulkan",
    "dokumen", "dokumentasi", "dosen", "dua", "dukung", "dukungan", "dunia", "efektif",
    "efektivitas", "efisien", "efisiensi", "ejaan", "ekspor", "eksternal", "ekstrak",
    "ekstraksi", "elemen", "empat", "enam", "evaluasi", "fakta", "fakultas", "fitur",
    "fondasi", "formal", "format", "frekuensi", "fungsi", "fungsional", "gabung",
    "gabungan", "gambar", "ganda", "ganjil", "ganti", "gaya", "gelar", "genap",
    "generalisasi", "gerakan", "guna", "gunakan", "hak", "hakikat", "halaman",
    "hambatan", "hanya", "hapus", "harus", "hasil", "himpunan", "hitung", "hubungan",
    "hukum", "huruf", "identifikasi", "ilmiah", "ilmu", "imbuhan", "implementasi",
    "indah", "indentasi", "indeks", "indonesia", "indra", "informasi", "informatika",
    "ingin", "ini", "injeksi", "inovasi", "institusi", "instrumen", "integrasi",
    "interaktif", "internal", "isi", "istilah", "istri", "item", "iterasi", "iteratif",
    "izin", "jadi", "jadwal", "jalan", "jarak", "jaringan", "jelas", "jenis", "jika",
    "juga", "judul", "jumlah", "jurnal", "jurusan", "kaidah", "kajian", "kalimat",
    "kami", "kamus", "kanan", "kandidat", "kapital", "karakter", "karena", "karier",
    "karya", "kata", "kategori", "ke", "keadaan", "keamanan", "keaslian", "kebenaran",
    "kebutuhan", "kecacatan", "kecerdasan", "kedua", "kegiatan", "kehilangan",
    "kejelasan", "kekurangan", "kelas", "kelayakan", "kelompok", "keluar", "keluaran",
    "kemampuan", "kembali", "kemudian", "kemunculan", "kendala", "kendali", "kepatuhan",
    "keputusan", "kerangka", "keras", "kerja", "kertas", "kesalahan", "keseluruhan",
    "kesempatan", "kesesuaian", "kesimpulan", "ketat", "ketepatan", "keterbatasan",
    "ketergantungan", "keterkaitan", "ketentuan", "ketiga", "ketik", "ketika",
    "khusus", "kinerja", "kiri", "klasifikasi", "kode", "koleksi", "kombinasi",
    "komponen", "komputer", "kondisi", "konfigurasi", "konkret", "konsep", "konsisten",
    "konsistensi", "kontainer", "konteks", "konten", "kontribusi", "kontrol",
    "koordinasi", "koreksi", "korpus", "kosakata", "kreatif", "kreativitas", "kritik",
    "kualitas", "kuantitas", "kuantitatif", "kuesioner", "kumpulan", "kunci", "kurang",
    "lain", "lainnya", "lakukan", "langkah", "lanjutan", "laporan", "latar", "latih",
    "layak", "layanan", "layar", "lebih", "lewat", "lima", "lingkungan", "logis",
    "lokal", "luas", "lubang", "lulus", "lunak", "mahasiswa", "maka", "makalah",
    "maksimal", "maksimum", "mampu", "mana", "manajemen", "manfaat", "manual",
    "manusia", "masalah", "masih", "masing", "masuk", "masukan", "masyarakat", "mata",
    "materi", "matematis", "maupun", "media", "melakukan", "melaksanakan", "melalui",
    "melibatkan", "meliputi", "memadai", "memahami", "memakai", "memanfaatkan",
    "dikenali", "diperbaiki", "menata", "lapisan", "paket", "pembacaan", "tempat",
    "seragam", "keseragaman", "menekan", "diserahkan", "berulang", "tersusun",
    "terkompresi", "lanjutan", "kompleks", "antarmuka", "pembelajaran", "perbaikan",
    "penerapan", "memisahkan", "terkompresi", "objektif", "perancangan", "keberhasilan",
    "memang", "memastikan", "memasukkan", "mematuhi", "membaca", "membahas", "membantu",
    "membangun", "membandingkan", "membedah", "membedakan", "memberi", "memberikan",
    "membentuk", "membuat", "membutuhkan", "memecahkan", "memegang", "memelihara",
    "memenuhi", "memeriksa", "memerlukan", "memetakan", "memicu", "memilih",
    "memiliki", "meminimalkan", "meminta", "memisahkan", "memperhatikan",
    "memperbaiki", "memperoleh", "mempersiapkan", "mempertahankan", "memperkuat",
    "memperlihatkan", "memperluas", "mempermudah", "memperoleh", "memprediksi",
    "memproses", "memuat", "memudahkan", "memungkinkan", "menambah", "menambahkan",
    "menampilkan", "menandai", "menangani", "mencakup", "mencapai", "mencari",
    "mencatat", "mencegah", "mencetak", "mencoba", "mendapat", "mendapatkan",
    "mendukung", "mendeteksi", "menegaskan", "menekankan", "menemukan", "menentukan",
    "menerapkan", "menerima", "mengacu", "mengakibatkan", "mengalami", "mengambil",
    "mengandung", "mengatasi", "mengatur", "mengelola", "mengelompokkan",
    "mengembangkan", "mengenai", "mengenali", "mengerti", "menggabungkan", "mengganti",
    "menggantikan", "menggunakan", "menghadapi", "menghasilkan", "menghemat",
    "menghindari", "menghitung", "mengikuti", "mengilustrasikan", "mengimplementasikan",
    "mengindikasikan", "menginformasikan", "mengingat", "menginginkan",
    "mengintegrasikan", "mengirimkan", "mengisi", "mengklasifikasikan",
    "mengkombinasikan", "mengonversi", "mengoreksi", "mengotomatisasi", "mengubah",
    "menguji", "mengukur", "mengulas", "mengunduh", "mengunggah", "mengumpulkan",
    "mengurangi", "mengurutkan", "meningkat", "meningkatkan", "meninjau", "menjadi",
    "menjaga", "menjamin", "menjelaskan", "menuju", "menulis", "menuliskan",
    "menunjukkan", "menuntut", "menurut", "menyajikan", "menyakinkan", "menyampaikan",
    "menyamakan", "menyatakan", "menyediakan", "menyebutkan", "menyelesaikan",
    "menyeragamkan", "menyesuaikan", "menyiapkan", "menyimpan", "menyimpulkan",
    "menyisipkan", "menyusun", "menyunting", "menyuntikkan", "merancang", "merupakan",
    "metode", "metodologi", "metrik", "milik", "matriks", "merapikan", "dirapikan",
    "perapian", "dipadukan", "memadukan", "model",
    "minimum", "miring", "modern", "modul", "morfosintaksis", "mulai", "multikelas",
    "multiperan", "muncul", "mutlak", "nama", "namun", "narasi", "naskah", "negara",
    "nilai", "nomor", "nyata", "objek", "objektif", "oleh", "operasi", "optimal",
    "otomatis", "pada", "padat", "paham", "pakai", "paling", "panduan", "panjang",
    "papan", "para", "paragraf", "parameter", "pasangan", "pasif", "pasti", "pedoman",
    "pekerjaan", "pelaksanaan", "pelatihan", "peluang", "pemahaman", "pemanfaatan",
    "pembangkitan", "pembangunan", "pembahasan", "pembentukan", "pemberian",
    "pembersihan", "pembimbing", "pembobotan", "pembelajaran", "pembongkaran",
    "pembuatan", "pemeliharaan", "pemeriksaan", "pemeringkatan", "pemetaan",
    "pemformatan", "pemilihan", "pemindahan", "pemisahan", "pemodelan", "pemrograman",
    "pemrosesan", "pemula", "penambahan", "penandaan", "penanganan", "penataan",
    "pencarian", "pencegahan", "pencerminan", "pencetakan", "pencocokan",
    "pendahuluan", "pendapat", "pendekatan", "pendeteksian", "penelitian",
    "peneliti", "penentuan", "penerapan", "pengajar", "pengaksesan", "pengalaman",
    "pengamatan", "pengambilan", "pengaruh", "pengarsipan", "pengaturan",
    "pengembangan", "pengelolaan", "pengenalan", "pengetahuan", "penggabungan",
    "penggantian", "penggunaan", "pengguna", "penghapusan", "penghitungan",
    "pengolahan", "pengujian", "pengukuran", "pengumpulan", "pengunduhan",
    "pengunggahan", "pengurangan", "pengurutan", "penilaian", "peningkatan",
    "peninjauan", "penjabaran", "penjelasan", "penomoran", "penting", "penuh",
    "penukaran", "penulis", "penulisan", "penumpukan", "penuntun", "penutup",
    "penyajian", "penyebab", "penyedot", "penyelesaian", "penyempurnaan",
    "penyeragaman", "penyesuaian", "penyimpanan", "penyisipan", "penyusunan",
    "penyuntingan", "penyuntikan", "peran", "perancangan", "perangkat", "perataan",
    "peraturan", "perbaikan", "perbandingan", "perbedaan", "perhitungan", "periksa",
    "perintah", "perjalanan", "perlu", "permasalahan", "permintaan", "permulaan",
    "pernyataan", "persamaan", "persen", "persentase", "persiapan", "pertama",
    "pertanyaan", "perubahan", "perusahaan", "pesan", "peta", "petunjuk", "pihak",
    "pikir", "pilihan", "pola", "polos", "posisi", "potongan", "prapemrosesan",
    "praktik", "praktis", "prediksi", "prinsip", "probabilistik", "probabilitas",
    "prodi", "program", "properti", "proses", "prosedur", "prototipe", "provinsi",
    "proyek", "publik", "pula", "pustaka", "putus", "rancangan", "ranah", "rangka",
    "rangkaian", "rapi", "rasio", "rata", "refleksi", "rekayasa", "rekomendasi",
    "relasi", "relevan", "relevansi", "rencana", "rentang", "respon", "respons",
    "rinci", "rincian", "ringkas", "ringkasan", "riset", "risiko", "riwayat",
    "romawi", "ruang", "rujukan", "rumit", "rumus", "rumusan", "runut", "rusak",
    "saat", "saja", "saksama", "salah", "salin", "salinan", "sama", "sampai",
    "sampel", "sangat", "saran", "sarana", "satu", "sebagai", "sebagaimana",
    "sebagian", "sebanyak", "sebelum", "sebelumnya", "sebesar", "sebuah", "secara",
    "sederhana", "sedikit", "sehingga", "sejak", "sejalan", "sekadar", "sekaligus",
    "sekarang", "sekitar", "sekitarnya", "selain", "selalu", "selama", "selanjutnya",
    "selesai", "seluruh", "semakin", "sementara", "semua", "semula", "sendiri",
    "sentimen", "seperti", "serangkaian", "sering", "serta", "serupa", "sesuai",
    "sesuatu", "setelah", "setiap", "siap", "sidang", "sifat", "signifikan",
    "siklus", "silakan", "simpan", "simpulan", "simulasi", "singkat", "singkatan",
    "sini", "sintaks", "sisi", "sistem", "sistematis", "sitasi", "situs", "skenario",
    "skor", "skripsi", "soal", "solusi", "spasi", "spesifik", "spesifikasi",
    "stabilitas", "standar", "standardisasi", "statistik", "status", "struktur",
    "struktural", "studi", "suatu", "subbab", "subjek", "subjektif", "substansi",
    "substitusi", "sudah", "suku", "sulit", "sumber", "sunting", "survei", "susun",
    "syarat", "tabel", "tahap", "tahapan", "tahun", "tampak", "tampil", "tampilan",
    "tanpa", "tanda", "tangkap", "tangkapan", "tantangan", "target", "tata",
    "tebal", "tegas", "teknik", "teknis", "teknologi", "teks", "telah", "teliti",
    "teman", "temuan", "temukan", "tentang", "tentu", "teoretis", "teori", "tepat",
    "teracak", "terarah", "teratas", "terawasi", "terbaca", "terbaik", "terbaru",
    "terbatas", "terbentuk", "terbuka", "tercantum", "tercatat", "tercetak",
    "terdalam", "terdapat", "terdeteksi", "terdiri", "terhadap", "terhubung",
    "terima", "terjadi", "terjaga", "terjamin", "terkait", "terkemuka", "terkini",
    "terkompresi", "terlebih", "terletak", "termasuk", "terpadu", "terpakai",
    "terpisah", "terpusat", "tersedia", "tersimpan", "terstruktur", "tertentu",
    "tertinggi", "teruji", "terunduh", "terutama", "tetap", "tetapi", "tiap",
    "tidak", "tiga", "tinggi", "tingkat", "tingkatan", "tinjauan", "tipe", "titik",
    "tokenisasi", "tombol", "topik", "total", "transisi", "transparan", "transposisi",
    "tugas", "tujuan", "tujuh", "tulis", "tulisan", "turut", "ucapan", "uji",
    "ukuran", "ulang", "umum", "umumnya", "undang", "unduh", "unggah", "unik",
    "universitas", "unsur", "untuk", "uraian", "urutan", "usaha", "usulan",
    "utama", "valid", "validasi", "variabel", "variasi", "vektor", "verifikasi",
    "versi", "visual", "visualisasi", "waktu", "walaupun", "warna", "wawasan",
    "wilayah", "wujud", "yaitu", "yakni", "yang", "zaman"
}


def compute_layout_cues(text: str, is_bold: int, is_center: int) -> dict[str, int]:
    return {
        "text": re.sub(r"\s+", " ", text).strip(),
        "is_bold": int(bool(is_bold)),
        "is_center": int(bool(is_center)),
    }


def extract_from_docx(docx_path: Path, source_tag: str) -> list[dict]:
    records = []
    if not docx_path.exists():
        return records
    doc = docx.Document(str(docx_path))
    in_bib = False
    for p in doc.paragraphs:
        txt = re.sub(r"\s+", " ", p.text).strip()
        if not txt or len(txt) < 3:
            continue
        style_name = p.style.name if p.style else ""
        if "daftar pustaka" in txt.lower() and style_name.startswith("Heading"):
            in_bib = True
        label = STYLE_CLASS_MAP.get(style_name)
        if not label and in_bib and len(txt) > 30 and re.search(r"\(\d{4}\)", txt):
            label = "Daftar Pustaka"
        if not label:
            # fallback for Daftar Pustaka entries formatted with Normal + hanging indent
            if re.search(r"\(\d{4}[a-z]?\)\.", txt) and len(txt) > 40:
                label = "Daftar Pustaka"
            else:
                continue

        is_bold = 1 if (label in ("Judul Bab", "Sub-bab", "Sub-sub-bab") or any(r.bold for r in p.runs)) else 0
        is_center = 1 if (label in ("Judul Bab", "Caption") or (p.alignment is not None and "CENTER" in str(p.alignment))) else 0

        # Restore explicit "Bab X " wording for Heading 1 so model sees natural chapter titles
        norm_txt = txt
        if label == "Judul Bab" and not norm_txt.lower().startswith("bab ") and norm_txt.lower() != "daftar pustaka":
            norm_txt = f"Bab {norm_txt}"

        records.append({**compute_layout_cues(norm_txt, is_bold, is_center), "label": label, "source": source_tag, "is_perturbed": 0})
    return records


def extract_from_pdf(pdf_path: Path) -> tuple[list[dict], list[str]]:
    records = []
    corpus_lines = []
    if not pdf_path.exists():
        return records, corpus_lines

    pdf = fitz.open(str(pdf_path))
    in_bib = False
    for pno in range(13, len(pdf)):  # start around Bab I onwards
        page = pdf[pno]
        blocks = page.get_text("dict").get("blocks", [])
        for blk in blocks:
            if blk.get("type") != 0:
                continue
            lines_text = []
            bold_chars = 0
            total_chars = 0
            sizes = []
            for ln in blk.get("lines", []):
                ln_str = "".join(sp.get("text", "") for sp in ln.get("spans", [])).strip()
                if ln_str:
                    lines_text.append(ln_str)
                for sp in ln.get("spans", []):
                    st = sp.get("text", "")
                    total_chars += len(st)
                    sizes.append(sp.get("size", 12))
                    if sp.get("flags", 0) & 16 or "Bold" in sp.get("font", ""):
                        bold_chars += len(st)

            txt = re.sub(r"\s+", " ", " ".join(lines_text)).strip()
            if not txt or len(txt) < 4:
                continue
            if re.fullmatch(r"\d{1,3}", txt):  # skip page numbers
                continue

            is_bold = 1 if total_chars > 0 and (bold_chars / max(total_chars, 1)) > 0.6 else 0
            x0, _, x1, _ = blk.get("bbox", (0, 0, 595, 0))
            center_x = (x0 + x1) / 2
            is_center = 1 if abs(center_x - 305) < 45 else 0

            low = txt.lower()
            if re.match(r"^bab\s+[ivx]+\b", low) or low == "daftar pustaka":
                if low == "daftar pustaka":
                    in_bib = True
                records.append({**compute_layout_cues(txt, is_bold, 1), "label": "Judul Bab", "source": "u.PDF", "is_perturbed": 0})
            elif in_bib and re.search(r"\(\d{4}[a-z]?\)", txt) and len(txt) > 35:
                records.append({**compute_layout_cues(txt, 0, 0), "label": "Daftar Pustaka", "source": "u.PDF", "is_perturbed": 0})
            elif re.match(r"^\d+\.\d+\.\d+\s+\S+", txt) and len(txt) < 110:
                records.append({**compute_layout_cues(txt, 1, 0), "label": "Sub-sub-bab", "source": "u.PDF", "is_perturbed": 0})
            elif re.match(r"^\d+\.\d+\s+\S+", txt) and len(txt) < 110:
                records.append({**compute_layout_cues(txt, 1, 0), "label": "Sub-bab", "source": "u.PDF", "is_perturbed": 0})
            elif re.match(r"^(tabel|gambar|potongan kode program)\s+\d+[-.]\d+", low) and len(txt) < 180:
                records.append({**compute_layout_cues(txt, 0, is_center), "label": "Caption", "source": "u.PDF", "is_perturbed": 0})
            elif not in_bib and len(txt) >= 65 and not is_bold:
                records.append({**compute_layout_cues(txt, 0, 0), "label": "Paragraf Isi", "source": "u.PDF", "is_perturbed": 0})
                corpus_lines.append(txt)
    return records, corpus_lines


def get_curated_domain_samples() -> list[dict]:
    """Supplementary clean KTIS structural samples to balance all 6 classes across CS/engineering theses."""
    samples = []
    chapters = [
        ("BAB I PENDAHULUAN", 1, 1), ("BAB II TINJAUAN PUSTAKA", 1, 1), ("BAB III METODE PENELITIAN", 1, 1),
        ("BAB IV IMPLEMENTASI DAN PENGUJIAN", 1, 1), ("BAB V KESIMPULAN DAN SARAN", 1, 1),
        ("Bab I Pendahuluan", 1, 1), ("Bab II Landasan Teori", 1, 1), ("Bab III Metodologi Penelitian", 1, 1),
        ("Bab IV Hasil dan Pembahasan", 1, 1), ("Bab V Penutup", 1, 1),
        ("DAFTAR PUSTAKA", 1, 1), ("Daftar Pustaka", 1, 1),
        ("BAB 1 PENDAHULUAN", 0, 0), ("BAB 2 LANDASAN TEORI", 0, 0), ("BAB 3 METODOLOGI", 0, 0),
        ("BAB 4 HASIL DAN PENGUJIAN", 0, 0), ("BAB 5 PENUTUP", 0, 0),
        ("Pendahuluan", 1, 1), ("Landasan Teori", 1, 1), ("Metodologi", 1, 1),
    ]
    for t, b, c in chapters:
        samples.append({"text": t, "is_bold": b, "is_center": c, "label": "Judul Bab", "source": "curated", "is_perturbed": 0})

    subbabs = [
        "1.1 Latar Belakang", "1.2 Rumusan Masalah", "1.3 Batasan Masalah", "1.4 Tujuan Penelitian",
        "1.5 Manfaat Penelitian", "2.1 Kajian Pustaka", "2.2 Dasar Teori", "2.3 Penelitian Terkait",
        "3.1 Tempat dan Waktu Penelitian", "3.2 Alat dan Bahan", "3.3 Tahapan Penelitian",
        "3.4 Perancangan Arsitektur Sistem", "3.5 Pengujian dan Evaluasi", "4.1 Implementasi Antarmuka",
        "4.2 Hasil Pengujian Black-Box", "4.3 Pembahasan Hasil", "5.1 Kesimpulan", "5.2 Saran",
        "Latar Belakang Masalah", "Rumusan dan Batasan Masalah", "Tujuan dan Manfaat",
        "Analisis Kebutuhan Sistem", "Perancangan Basis Data", "Evaluasi Kinerja Model",
    ]
    for t in subbabs:
        samples.append({"text": t, "is_bold": 1, "is_center": 0, "label": "Sub-bab", "source": "curated", "is_perturbed": 0})

    subsubbabs = [
        "2.2.1 Karya Tulis Ilmiah dan Standar Tata Tulis", "2.2.2 Standar Dokumen Office Open XML",
        "2.2.3 Pembobotan TF-IDF dan Klasifikasi SVM", "2.2.4 Algoritma Damerau-Levenshtein Distance",
        "2.2.5 Model Bahasa Statistik Bigram N-Gram", "3.3.1 Identifikasi Kebutuhan Pengguna",
        "3.3.2 Perancangan Cepat Prototipe", "3.4.1 Ekstraksi Struktur Paragraf OOXML",
        "3.4.2 Pemrosesan Machine Learning Lokal", "3.4.3 Injeksi Konten ke Master Template",
        "4.1.1 Implementasi Modul Autentikasi Pengguna", "4.1.2 Implementasi Halaman Unggah Dokumen",
        "4.1.3 Implementasi Layar Review Interaktif", "4.2.1 Pengujian Akurasi Klasifikasi",
        "4.2.2 Pengujian Koreksi Ejaan Bahasa Indonesia", "4.2.3 Validasi Tata Letak pada Microsoft Word",
        "4.2.4 Evaluasi Usability Menggunakan Kuesioner SUS",
    ]
    for t in subsubbabs:
        samples.append({"text": t, "is_bold": 1, "is_center": 0, "label": "Sub-sub-bab", "source": "curated", "is_perturbed": 0})

    captions = [
        ("Gambar 1.1. Ilustrasi ketidaksesuaian format naskah mentah", 0, 1),
        ("Gambar 2.1. Arsitektur pemrosesan dokumen Office Open XML", 0, 1),
        ("Gambar 3.1. Diagram alir tahapan metode Prototipe", 0, 1),
        ("Gambar 3.2. Diagram alur arsitektur sistem terintegrasi", 0, 1),
        ("Gambar 4.1. Tampilan antarmuka unggah dokumen dan review interaktif", 0, 1),
        ("Gambar 4.2. Grafik perbandingan akurasi model klasifikasi", 0, 1),
        ("Tabel 2.1. Ringkasan perbandingan penelitian terdahulu", 0, 0),
        ("Tabel 3.1. Spesifikasi perangkat keras pengembangan", 0, 0),
        ("Tabel 3.2. Spesifikasi perangkat lunak dan pustaka", 0, 0),
        ("Tabel 3.3. Aturan pemetaan elemen ke style OOXML KTIS", 0, 0),
        ("Tabel 4.1. Hasil pengujian fungsional sistem dengan Black-Box", 0, 0),
        ("Tabel 4.2. Rekapitulasi skor evaluasi model Machine Learning", 0, 0),
        ("Tabel 4.3. Hasil pemeriksaan validasi tata letak pada Word", 0, 0),
        ("Potongan Kode Program 4.1. Fungsi pembacaan blok XML paragraf", 0, 0),
        ("Potongan Kode Program 4.2. Fungsi injeksi atribut italic OOXML", 0, 0),
        ("Potongan Kode Program 4.3. Implementasi perhitungan jarak sunting", 0, 0),
    ]
    for t, b, c in captions:
        samples.append({"text": t, "is_bold": b, "is_center": c, "label": "Caption", "source": "curated", "is_perturbed": 0})

    bibs = [
        "Brooke, J. (1996). SUS: A quick and dirty usability scale. In Usability Evaluation in Industry (pp. 189-194). Taylor & Francis.",
        "Damerau, F. J. (1964). A technique for computer detection and correction of spelling errors. Communications of the ACM, 7(3), 171-176.",
        "Ecma International. (2021). ECMA-376: Office Open XML File Formats (5th ed.). Ecma International.",
        "Fahma, A. I., Cholissodin, I., & Perdana, R. S. (2018). Identifikasi kesalahan penulisan kata pada dokumen berbahasa Indonesia menggunakan N-gram dan Levenshtein Distance. JPTIIK, 2(1), 53-62.",
        "Hidayat, S., Napitupulu, H., & Gusriani, N. (2024). Penerapan model Support Vector Machine pada kasus klasifikasi teks. SISINFO, 6(2), 112-120.",
        "Kusuma, A. T., & Ratnasari, C. I. (2023). Comparison of spell correction in Bahasa Indonesia: Peter Norvig, LSTM, and N-gram. JIKO, 6(3), 214-220.",
        "Manning, C. D., Raghavan, P., & Schutze, H. (2008). Introduction to Information Retrieval. Cambridge University Press.",
        "Pedregosa, F., Varoquaux, G., Gramfort, A., Michel, V., Thirion, B., & Duchesnay, E. (2011). Scikit-learn: Machine Learning in Python. Journal of Machine Learning Research, 12, 2825-2830.",
        "Pressman, R. S., & Maxim, B. R. (2020). Software Engineering: A Practitioner's Approach (9th ed.). McGraw-Hill Education.",
        "Santoso, P., Yuliawati, P., Shalahuddin, R., & Wibawa, A. P. (2019). Damerau Levenshtein Distance for Indonesian Spelling Correction. Jurnal Informatika UAD.",
        "Sommerville, I. (2016). Software Engineering (10th ed.). Pearson Education.",
        "Wahyudi, T., Rudiman, & Verdikha, N. A. (2024). Klasifikasi sentimen menggunakan ekstraksi fitur TF-IDF dan metode Support Vector Machine (SVM). Jurnal Teknologi Informasi, 18(2), 45-54.",
    ]
    for t in bibs:
        samples.append({"text": t, "is_bold": 0, "is_center": 0, "label": "Daftar Pustaka", "source": "curated", "is_perturbed": 0})

    return samples


def add_unstructured_perturbations(records: list[dict]) -> list[dict]:
    """Simulate messy student .docx uploads (stripped bold/center, unstyled headings) so model relies on text + XML."""
    augmented = list(records)
    for rec in records:
        lbl = rec["label"]
        if lbl in ("Judul Bab", "Sub-bab", "Sub-sub-bab", "Caption"):
            # Messy variant: author forgot bold and centering completely
            augmented.append({
                "text": rec["text"],
                "is_bold": 0,
                "is_center": 0,
                "label": lbl,
                "source": rec["source"],
                "is_perturbed": 1,
            })
        elif lbl == "Paragraf Isi" and len(augmented) < 1200:
            # Occasionally a body paragraph might be mistakenly bolded or centered in messy files
            if hash(rec["text"]) % 5 == 0:
                augmented.append({
                    "text": rec["text"],
                    "is_bold": 1,
                    "is_center": 0,
                    "label": "Paragraf Isi",
                    "source": rec["source"],
                    "is_perturbed": 1,
                })
    return augmented


def build_all() -> None:
    docx_recs = extract_from_docx(LAPORAN_DOCX, "laporan_ktis")
    tpl_recs = extract_from_docx(TEMPLATE_DOCX, "template_ktis")
    pdf_recs, pdf_corpus = extract_from_pdf(REF_PDF)
    curated_recs = get_curated_domain_samples()

    raw_all = docx_recs + tpl_recs + pdf_recs + curated_recs
    # Deduplicate exact (text, label, is_bold, is_center) while keeping distinct styles
    seen = set()
    deduped = []
    for r in raw_all:
        key = (r["text"], r["label"], r["is_bold"], r["is_center"])
        if key not in seen:
            seen.add(key)
            deduped.append(r)

    final_records = add_unstructured_perturbations(deduped)

    with OUT_CSV.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["text", "label", "is_bold", "is_center", "source", "is_perturbed"])
        writer.writeheader()
        writer.writerows(final_records)

    # Corpus for Bigram N-Gram + KBBI vocabulary
    eng_markers = {"the", "and", "with", "for", "from", "that", "this", "are", "was", "were", "which", "using", "based"}
    eng_blacklist = eng_markers | {
        "above", "achievement", "act", "ai", "al", "alpha", "alwin", "amelia", "approval",
        "assembly", "attractiveness", "author", "automated", "benchmark", "boundary", "box",
        "chapter", "choice", "comparison", "conference", "coping", "correction", "dependability",
        "design", "detection", "development", "digital", "documents", "docx", "edition",
        "efficiency", "emotional", "ending", "endings", "english", "errors", "esteem",
        "evaluating", "excellent", "exe", "executable", "exhaustion", "experience", "figure",
        "frequency", "friction", "international", "interoperability", "itch", "journal", "jszip",
        "language", "levenshtein", "liany", "loop", "maslach", "method", "need", "novelty",
        "ontology", "overlay", "paper", "people", "perspicuity", "ph", "pleaser", "pleasing",
        "portability", "pp", "pre", "proceedings", "published", "py", "quality", "questionnaire",
        "quick", "rejection", "research", "results", "schrepp", "screen", "self", "size",
        "spelling", "stimulation", "study", "table", "understanding", "university", "vol",
        "wilcoxon", "xmldom", "zalika",
    }

    def is_clean_id_paragraph(text: str) -> bool:
        toks = re.findall(r"[a-z]+", text.lower())
        if len(toks) < 6:
            return False
        if sum(t in eng_markers for t in toks) >= 2:
            return False
        if re.search(r"\(\d{4}[a-z]?\)\.", text):
            return False
        return True

    laporan_doc = docx.Document(str(LAPORAN_DOCX))
    laporan_corpus = [
        re.sub(r"\s+", " ", p.text).strip()
        for p in laporan_doc.paragraphs
        if len(p.text.strip()) >= 40 and is_clean_id_paragraph(p.text)
    ]
    all_corpus = laporan_corpus + [c for c in pdf_corpus if is_clean_id_paragraph(c)]
    with OUT_CORPUS.open("w", encoding="utf-8") as f:
        for line in all_corpus:
            f.write(line + "\n")

    tidak_baku = set(json.loads(TIDAK_BAKU_PATH.read_text(encoding="utf-8")).keys())
    asing = {w.strip().lower() for w in ISTILAH_ASING_PATH.read_text(encoding="utf-8").splitlines() if w.strip()}

    # Add frequent Indonesian academic tokens from corpus that are NOT typo/slang/foreign/English
    token_counts: Counter[str] = Counter()
    for line in all_corpus:
        for tok in re.findall(r"[a-z]+", line.lower()):
            if 2 <= len(tok) <= 24:
                token_counts[tok] += 1

    corpus_vocab = {
        tok
        for tok, cnt in token_counts.items()
        if cnt >= 2 and tok not in tidak_baku and tok not in asing and tok not in eng_blacklist
    }
    full_kbbi = sorted((CORE_ID_VOCAB | corpus_vocab) - tidak_baku - asing)
    with OUT_KBBI.open("w", encoding="utf-8") as f:
        for w in full_kbbi:
            f.write(w + "\n")

    dist = Counter(r["label"] for r in final_records)
    print(f"Dataset saved: {OUT_CSV} ({len(final_records)} rows)")
    for k, v in sorted(dist.items()):
        print(f"  - {k}: {v}")
    print(f"Corpus saved: {OUT_CORPUS} ({len(all_corpus)} paragraphs)")
    print(f"KBBI vocabulary saved: {OUT_KBBI} ({len(full_kbbi)} standard words)")


if __name__ == "__main__":
    build_all()
