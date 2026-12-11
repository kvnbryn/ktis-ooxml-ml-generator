---
title: Asisten Tata Tulis KTIS
emoji: 📘
colorFrom: blue
colorTo: slate
sdk: docker
app_port: 7860
pinned: false
---

# Asisten Tata Tulis KTIS — Generator Format Karya Tulis Ilmiah & Koreksi Ejaan

Aplikasi *web* untuk menata ulang naskah Word (`.docx`) mentah yang belum terstruktur menjadi dokumen sesuai standar **KTIS Fakultas Teknik Universitas Sam Ratulangi** (A4, margin `4-3-3-3 cm`, penomoran Romawi–Arab, cetak miring istilah asing, serta kelestarian gambar dan tabel) secara **100% lokal tanpa API AI eksternal**.

## Fitur Utama

- **Klasifikasi Struktur Otomatis (TF-IDF + XML Features + Calibrated LinearSVC)**: Mengelompokkan blok naskah ke 6 kelas (*Judul Bab*, *Sub-bab*, *Sub-sub-bab*, *Paragraf Isi*, *Caption*, *Daftar Pustaka*) dengan akurasi uji `98,25%`.
- **Koreksi Ejaan Lokal & Istilah Asing**: Memadukan kamus baku KBBI (`1.605` entri), kamus kata tidak baku (`105` pasangan), aturan morfosintaksis awalan/preposisi `di-`, *Damerau-Levenshtein Distance*, *Bigram N-Gram*, serta daftar istilah asing (`213` istilah).
- **Injeksi Langsung OOXML**: Membaca & menyusun ulang `word/document.xml` tanpa merusak *section break*, *heading style*, halaman sampul, lembar pengesahan (termasuk pelebaran otomatis nama + NIP Pembimbing I & II), gambar, maupun tabel.
- **Audit Akademik Otomatis**: Memeriksa kelengkapan Bab I–V, Daftar Pustaka, urutan nomor gambar/tabel, kesesuaian sitasi dengan daftar pustaka, dan deteksi kalimat terlalu panjang.
- ***Human-in-the-Loop Retraining***: Koreksi label oleh Mahasiswa dicatat ke basis data untuk dilatih ulang langsung oleh Admin Prodi (*hot-reload* model & grafik evaluasi).

## Akun Contoh untuk Mencoba

- **Mahasiswa**: `kevin.kalengkongan@unsrat.ac.id` / `KevinKTIS2026!`
- **Admin Prodi**: `admin@unsrat.ac.id` / `AdminKTIS2026!`

## Deploy Cepat

### 1. Hugging Face Spaces (Gratis — 2 vCPU, 16 GB RAM)
Jalankan skrip siap pakai di PowerShell:
```powershell
.\scripts\deploy-hf.ps1
```

### 2. Railway / VPS Linux dengan Docker Compose
```bash
docker compose up -d --build
```
Atau hubungkan repositori GitHub ini langsung ke **Railway** (`Deploy from GitHub repo`) — konfigurasi sudah siap pada [Dockerfile](Dockerfile) dan [railway.json](railway.json).
