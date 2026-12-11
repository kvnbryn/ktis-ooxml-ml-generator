"""Generate an extreme worst-case messy thesis (.docx) file to stress-test the KTIS generator."""
from pathlib import Path
import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.shared import Cm, Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "outputs" / "Uji_Naskah_Super_Berantakan_Ekstrem.docx"
IMG_1 = ROOT / "ml-service" / "artifacts" / "chart2_confusion_matrix_svm.png"
IMG_2 = ROOT / "ml-service" / "artifacts" / "chart4_spell_correction_eval.png"

# Garish, deliberately inconsistent visual presets rotated across paragraphs
CHAOS_PRESETS = [
    {
        "font": "Comic Sans MS",
        "size": Pt(14),
        "color": RGBColor(0xCC, 0x00, 0x00),  # red
        "align": WD_ALIGN_PARAGRAPH.RIGHT,
        "spacing": 2.3,
        "indent": Cm(2.4),
        "highlight": None,
    },
    {
        "font": "Courier New",
        "size": Pt(8.5),
        "color": RGBColor(0x7A, 0x00, 0xCC),  # purple
        "align": WD_ALIGN_PARAGRAPH.CENTER,
        "spacing": 0.85,
        "indent": Cm(0.0),
        "highlight": WD_COLOR_INDEX.YELLOW,
    },
    {
        "font": "Impact",
        "size": Pt(17),
        "color": RGBColor(0x00, 0x88, 0x00),  # bright green
        "align": WD_ALIGN_PARAGRAPH.LEFT,
        "spacing": 2.5,
        "indent": Cm(3.2),
        "highlight": None,
    },
    {
        "font": "Verdana",
        "size": Pt(9),
        "color": RGBColor(0xD9, 0x5F, 0x02),  # orange
        "align": WD_ALIGN_PARAGRAPH.RIGHT,
        "spacing": 1.0,
        "indent": Cm(1.5),
        "highlight": WD_COLOR_INDEX.TURQUOISE,
    },
    {
        "font": "Arial",
        "size": Pt(20),
        "color": RGBColor(0x00, 0x44, 0xCC),  # blue
        "align": WD_ALIGN_PARAGRAPH.CENTER,
        "spacing": 2.1,
        "indent": Cm(0.6),
        "highlight": None,
    },
    {
        "font": "Calibri",
        "size": Pt(15),
        "color": RGBColor(0xCC, 0x00, 0x00),
        "align": WD_ALIGN_PARAGRAPH.LEFT,
        "spacing": 0.9,
        "indent": Cm(2.8),
        "highlight": WD_COLOR_INDEX.YELLOW,
    },
]


def add_chaos_paragraph(
    doc: docx.Document,
    text: str,
    preset_idx: int,
    *,
    is_chapter: bool = False,
    italic: bool = False,
) -> None:
    """Append a paragraph with wildly inconsistent formatting and no Word Heading styles."""
    preset = CHAOS_PRESETS[preset_idx % len(CHAOS_PRESETS)]
    p = doc.add_paragraph(style="Normal")
    p.alignment = preset["align"]
    pf = p.paragraph_format
    pf.line_spacing = preset["spacing"]
    pf.left_indent = preset["indent"]
    pf.space_before = Pt(14 if not is_chapter else 0)
    pf.space_after = Pt(2 if is_chapter else 18)

    r = p.add_run(text)
    r.font.name = preset["font"]
    # Intentionally make BAB headings tiny and unbolded, unlike standard KTIS
    r.font.size = Pt(9.5) if is_chapter else preset["size"]
    r.font.color.rgb = preset["color"]
    r.bold = False
    r.italic = italic
    if preset["highlight"] is not None:
        r.font.highlight_color = preset["highlight"]


def add_chaos_table(doc: docx.Document, headers: list[str], rows: list[list[str]], preset_offset: int) -> None:
    """Create a deliberately mismatched table using garish fonts, colors, and alignments."""
    tbl = doc.add_table(rows=1 + len(rows), cols=len(headers))
    all_rows = [headers] + rows
    for r_idx, row_vals in enumerate(all_rows):
        for c_idx, val in enumerate(row_vals):
            preset = CHAOS_PRESETS[(r_idx + c_idx + preset_offset) % len(CHAOS_PRESETS)]
            p_cell = tbl.cell(r_idx, c_idx).paragraphs[0]
            p_cell.alignment = WD_ALIGN_PARAGRAPH.RIGHT if (r_idx + c_idx) % 2 == 0 else WD_ALIGN_PARAGRAPH.CENTER
            run = p_cell.add_run(val)
            run.font.name = preset["font"]
            run.font.size = Pt(9 if r_idx > 0 else 13)
            run.font.color.rgb = preset["color"]
            run.bold = r_idx > 0


def main() -> None:
    doc = docx.Document()

    # Legal paper size (8.5 x 14 in) and severely lopsided margins
    sec = doc.sections[0]
    sec.page_width = Inches(8.5)
    sec.page_height = Inches(14.0)
    sec.left_margin = Cm(1.2)
    sec.top_margin = Cm(0.9)
    sec.right_margin = Cm(4.5)
    sec.bottom_margin = Cm(1.1)

    normal = doc.styles["Normal"]
    normal.font.name = "Comic Sans MS"
    normal.font.size = Pt(14)

    # BAB I
    add_chaos_paragraph(doc, "BAB I PENDAHULUAN", 0, is_chapter=True)
    add_chaos_paragraph(doc, "1.1 Latar Belakang", 1, italic=True)
    add_chaos_paragraph(
        doc,
        "Penyusunan dokmuen karya tulis ilmiah mahasiswa sering mengalami kendala pada keseragaman layout, "
        "spasi baris, serta penandaan istilah asing dalam aplikasi pengolah kata. Banyak laporan tugas akhir "
        "di buat secara manual tanpa memperhatikan template resmi, sehingga penulis harus memperbaiki tata letak "
        "berulang kali dirumah maupun dikampus serta meningkatkan resiko kesalahan pengetikan.",
        2,
    )
    add_chaos_paragraph(
        doc,
        "Dalam peneltiian ini, sisetm dirancang menggunakan arsitektur software lokal dan pipeline machine learning "
        "agar tidak bergantung pada layanan pihak ketiga. Pendekatan klasifkasi struktur otomatis digunakan untuk "
        "memetakan dokmuen berantakan beserta analisa koreksi kata tidak baku sesuai kaidah KBBI secara moderen.",
        3,
    )

    add_chaos_paragraph(doc, "1.2 Rumusan Masalah", 4)
    add_chaos_paragraph(
        doc,
        "Bagaimana merancang algortima klasifkasi struktur bagian laporan ilmiah secara efektip melalui standarisasi "
        "ekstraksi fitur dan perbaikan kesalahan ejaan dari dataset lokal sebelum disuntikkan ke dalam template resmi?",
        5,
    )

    add_chaos_paragraph(doc, "1.3 Batasan Masalah", 0)
    add_chaos_paragraph(
        doc,
        "Masukan sisetm berupa berkas Microsoft Word berekstensi .docx berbahasa Indonesia yang berjalan pada server "
        "lokal tanpa API eksternal. Seluruh aktifitas pemrosesan backend dan koreksi ejaan dijalankan otmoatis.",
        1,
    )

    add_chaos_paragraph(doc, "1.4 Tujuan Penelitian", 2)
    add_chaos_paragraph(
        doc,
        "Tujuan peneltiian ini adalah membangun perangkat lunak berbasis web dengan antarmuka interface interaktif "
        "guna menjaga kwalitas dokumen ilmiah dan mendeteksi kesalahan penulisan kata secara konsisten.",
        3,
    )

    # BAB II
    add_chaos_paragraph(doc, "BAB II LANDASAN TEORI", 4, is_chapter=True)
    add_chaos_paragraph(doc, "2.1 Kajian Pustaka", 5)
    add_chaos_paragraph(
        doc,
        "Penelitian terdahulu membuktikan bahwa metoda ekstraksi fitur teks dapat dipadukan dengan pengenalan "
        "elemen tata letak fisik untuk meningkatkan akurasi klasifkasi dokumen ilmiah (Wijaya, 2022). Selain itu, "
        "koreksi ejaan berbasis jarak sunting efektif mengatasi kesalahan ketik pada korpus bahasa Indonesia (Damerau, 1964), "
        "sementara evaluasi tata letak otomatis turut menekan beban penyuntingan (Santoso, 2023).",
        0,
    )

    add_chaos_paragraph(doc, "2.2 Dasar Teori", 1)
    add_chaos_paragraph(doc, "2.2.1 Arsitektur Aplikasi Web dan Basis Data", 2)
    add_chaos_paragraph(
        doc,
        "Sistim web moderen memisahkan lapisan frontend untuk interaksi pengguna dan lapisan backend untuk "
        "pemrosesan data pada database lokal. Pemisahan peran ini menjaga keamanan riwayat berkas yang di simpan "
        "oleh setiap pengguna di dalam server internal.",
        3,
    )

    add_chaos_paragraph(doc, "2.2.2 Ekstraksi Struktur Office Open XML", 4)
    add_chaos_paragraph(
        doc,
        "Berkas pengolah kata tersusun atas paket XML terkompresi yang menyimpan teks paragraf, properti huruf, "
        "serta aset gambar didalam direktori internal. Pembacaan langsung struktur XML memungkinkan pemetaan "
        "layout tanpa merusak konfigurasi halaman asli.",
        5,
    )

    # BAB III
    add_chaos_paragraph(doc, "BAB III METODOLOGI PENELITIAN", 0, is_chapter=True)
    add_chaos_paragraph(doc, "3.1 Tempat dan Waktu Penelitian", 1)
    add_chaos_paragraph(
        doc,
        "Praktek perancangan dan pengujain perangkat lunak dilaksanakan pada lingkungan Program Studi S1 Teknik "
        "Informatika Universitas Sam Ratulangi.",
        2,
    )

    add_chaos_paragraph(doc, "3.2 Tahapan Pengembangan Sistem", 3)
    add_chaos_paragraph(
        doc,
        "Pengembangan sisetm menerapkan tehnik prototipe bertahap karna setiap modul membutuhkan evaluais berulang "
        "bersama pengguna. Data uji diambil dari dokumen laporan mahasiswa agar model dapat mengukur metrik "
        "accuracy, precision, dan recall secara obyektif.",
        4,
    )

    if IMG_1.exists():
        p_img1 = doc.add_paragraph(style="Normal")
        p_img1.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        p_img1.paragraph_format.left_indent = Cm(2.5)
        p_img1.add_run().add_picture(str(IMG_1), width=Inches(3.6))
    add_chaos_paragraph(doc, "Gambar 3.1. Ilustrasi matriks pengujain klasifkasi struktur blok dokumen", 5)

    # BAB IV
    add_chaos_paragraph(doc, "BAB IV HASIL DAN PEMBAHASAN", 0, is_chapter=True)
    add_chaos_paragraph(doc, "4.1 Hasil Implementasi Sistem", 1)
    add_chaos_paragraph(
        doc,
        "Seluruh fungsi unggah dokmuen mentah, layar review interaktif, dan mesin injeksi ke dalam master template "
        "telah di uji menggunakan framework moderen berbasis TypeScript dan Python. Hasil implementais menampilkan "
        "kwalitas tata letak yang seragam serta bebas kesalahan ketik.",
        2,
    )

    if IMG_2.exists():
        p_img2 = doc.add_paragraph(style="Normal")
        p_img2.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        p_img2.paragraph_format.left_indent = Cm(3.0)
        p_img2.add_run().add_picture(str(IMG_2), width=Inches(3.4))
    # Intentionally jump from Gambar 3.1 to Gambar 3.3 to trigger caption numbering audit
    add_chaos_paragraph(doc, "Gambar 3.3. Grafik perbandingan metrik evaluais kinerja modul lokal", 3)

    add_chaos_paragraph(doc, "4.2 Hasil Pengujian Fungsional", 4)
    add_chaos_paragraph(
        doc,
        "Pengujain blackbox dilakukan untuk memastikan seluruh alur mulai dari autentikasi pengguna hingga "
        "pengunduhan berkas akhir berjalan sesuai rancangan.",
        5,
    )

    add_chaos_paragraph(doc, "Tabel 4.1. Ringkasan skenario pengujain fungsional aplikasi", 0)
    add_chaos_table(
        doc,
        ["No", "Skenario Pengujain", "Hasil yang Diharapkan"],
        [
            ["1", "Autentikasi Mahasiswa & Admin", "Masuk sesuai hak akses"],
            ["2", "Ekstraksi & Klasifkasi Blok", "Judul bab, paragraf, dan tabel terbaca"],
            ["3", "Injeksi ke Template KTIS", "Hasil sesuai A4 margin 4-3-3-3 cm"],
        ],
        preset_offset=1,
    )

    add_chaos_paragraph(doc, "Tabel 4.2. Evaluais perbaikan ejaan dan istilah asing pada pipeline lokal", 1)
    add_chaos_table(
        doc,
        ["Komponen", "Metoda Uji", "Status"],
        [
            ["Klasifikasi Bab", "TF-IDF + LinearSVC", "Lulus"],
            ["Koreksi Ejaan", "Damerau-Levenshtein + Bigram", "Lulus"],
        ],
        preset_offset=3,
    )

    add_chaos_paragraph(doc, "4.3 Pembahasan", 2)
    add_chaos_paragraph(
        doc,
        "Berdasarkan hasil evaluais menyeluruh yang dilaksanakan terhadap berbagai sampel berkas naskah mentah mahasiswa "
        "yang memiliki susunan halaman kacau, ukuran kertas tidak standar, jenis huruf acak, warna teks mencolok, "
        "serta penulisan kata tidak baku, penggabungan modul klasifkasi struktur lokal berbasis pembelajaran mesin, "
        "pemeriksaan ejaan statistik, dan injeksi template OOXML terbukti mampu memperbaiki kepatuhan dokumen terhadap "
        "pedoman resmi KTIS secara konsisten sebelum berkas tersebut diserahkan kepada dosen pembimbing untuk ditinjau lebih lanjut.",
        3,
    )

    # BAB V
    add_chaos_paragraph(doc, "BAB V PENUTUP", 4, is_chapter=True)
    add_chaos_paragraph(doc, "5.1 Kesimpulan", 5)
    add_chaos_paragraph(
        doc,
        "Aplikasi web generator format dokumen karya tulis ilmiah berhasil di bangun dengan memadukan ekstraksi "
        "OOXML, model machine learning pada dataset lokal, dan mekanisme validasi interaktif pengguna.",
        0,
    )

    add_chaos_paragraph(doc, "5.2 Saran", 1)
    add_chaos_paragraph(
        doc,
        "Pengembangan lanjutan dapat memperluas dataset pelatihan dengan variasi format tabel kompleks serta "
        "menambah dukungan multi-template untuk kebutuhan jurnal ilmiah.",
        2,
    )

    # DAFTAR PUSTAKA (omits Santoso 2023; includes uncited Brooke 1996)
    add_chaos_paragraph(doc, "Daftar Pustaka", 3, is_chapter=True)
    add_chaos_paragraph(
        doc,
        "Brooke, J. (1996). SUS: A quick and dirty usability scale. In Usability Evaluation in Industry (pp. 189-194). Taylor & Francis.",
        4,
    )
    add_chaos_paragraph(
        doc,
        "Damerau, F. J. (1964). A technique for computer detection and correction of spelling errors. Communications of the ACM, 7(3), 171-176.",
        5,
    )
    add_chaos_paragraph(
        doc,
        "Ecma International. (2021). ECMA-376: Office Open XML File Formats (5th ed.). Ecma International.",
        0,
    )
    add_chaos_paragraph(
        doc,
        "Wijaya, A. (2022). Klasifikasi Struktur Dokumen Akademik Berbasis TF-IDF dan LinearSVC. Jurnal Informatika Nusantara, 8(2), 45-56.",
        1,
    )

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(OUT_PATH))
    print("Generated extreme chaos DOCX:", OUT_PATH)


if __name__ == "__main__":
    main()
