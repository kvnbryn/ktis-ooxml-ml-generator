"""Generate a comprehensive, realistic messy Seminar Hasil (.docx) test file for live web testing."""
from pathlib import Path
import docx
from docx.shared import Cm, Pt, Inches

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "outputs" / "Uji_Naskah_Mentah_Semhas_KTIS_v2.docx"
IMG_1 = ROOT / "ml-service" / "artifacts" / "chart2_confusion_matrix_svm.png"
IMG_2 = ROOT / "ml-service" / "artifacts" / "chart4_spell_correction_eval.png"


def add_messy_p(doc: docx.Document, text: str, bold: bool = False):
    p = doc.add_paragraph()
    r = p.add_run(text)
    r.font.name = "Calibri"
    r.font.size = Pt(11)
    r.bold = bold
    return p


def main() -> None:
    doc = docx.Document()

    # Wrong paper size (Letter) and wrong margins (1.8 cm), single spacing, Calibri 11pt, no Heading styles
    sec = doc.sections[0]
    sec.page_width = Inches(8.5)
    sec.page_height = Inches(11.0)
    sec.left_margin = Cm(1.8)
    sec.top_margin = Cm(1.8)
    sec.right_margin = Cm(1.8)
    sec.bottom_margin = Cm(1.8)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)

    # BAB I
    add_messy_p(doc, "BAB I PENDAHULUAN", bold=False)
    add_messy_p(doc, "1.1 Latar Belakang", bold=False)
    add_messy_p(
        doc,
        "Penyusunan dokmuen karya tulis ilmiah mahasiswa sering mengalami kendala pada keseragaman margin, "
        "spasi baris, serta penandaan istilah asing dalam aplikasi pengolah kata. Banyak laporan tugas akhir "
        "di buat secara manual tanpa memperhatikan standar resmi, sehingga penulis harus memperbaiki layout "
        "berulang kali dirumah maupun dikampus.",
    )
    add_messy_p(
        doc,
        "Dalam peneltiian ini, sisetm dirancang menggunakan arsitektur aplikasi web lokal tanpa bergantung pada "
        "API eksternal pihak ketiga. Pendekatan machine learning digunakan agar struktur dokmuen yang masih "
        "berantakan dapat dikenali secara otomatis beserta analisa koreksi kota baku sesuai kaidah KBBI.",
    )

    add_messy_p(doc, "1.2 Rumusan Masalah", bold=False)
    add_messy_p(
        doc,
        "Bagaimana merancang algortima klasifikasi struktur bagian laporan ilmiah secara efektip dan melakukan "
        "standarisasi kata menggunakan dataset lokal sebelum disuntikkan ke dalam template resmi?",
    )

    add_messy_p(doc, "1.3 Batasan Masalah", bold=False)
    add_messy_p(
        doc,
        "Masukan sisetm berupa berkas Microsoft Word berekstensi .docx berbahasa Indonesia yang dapat disunting. "
        "Seluruh pemrosesan backend, klasifikasi struktur, dan perbaikan ejaan dijalankan secara lokal tanpa "
        "layanan pihak ketiga.",
    )

    add_messy_p(doc, "1.4 Tujuan Penelitian", bold=False)
    add_messy_p(
        doc,
        "Tujuan penelitian ini adalah membangun perangkat lunak berbasis web dengan antarmuka interface interaktif "
        "untuk menata format dokumen ilmiah serta mendeteksi kesalahan penulisan kata secara konsisten.",
    )

    # BAB II
    add_messy_p(doc, "BAB II LANDASAN TEORI", bold=False)
    add_messy_p(doc, "2.1 Kajian Pustaka", bold=False)
    add_messy_p(
        doc,
        "Penelitian terdahulu membuktikan bahwa metoda ekstraksi fitur teks dapat dipadukan dengan pengenalan "
        "elemen tata letak fisik untuk meningkatkan akurasi klasifikasi dokumen ilmiah (Wijaya, 2022). Di sisi lain, koreksi "
        "ejaan berbasis jarak sunting efektif mengatasi kesalahan ketik manusia pada korpus bahasa Indonesia (Damerau, 1964).",
    )

    add_messy_p(doc, "2.2 Dasar Teori", bold=False)
    add_messy_p(doc, "2.2.1 Arsitektur Aplikasi Web dan Basis Data", bold=False)
    add_messy_p(
        doc,
        "Aplikasi web modern memisahkan lapisan frontend untuk interaksi pengguna dan lapisan backend untuk "
        "pemrosesan data pada database lokal. Pemisahan peran ini menjaga keamanan riwayat berkas yang di simpan "
        "oleh setiap pengguna.",
    )

    add_messy_p(doc, "2.2.2 Ekstraksi Struktur Office Open XML", bold=False)
    add_messy_p(
        doc,
        "Berkas pengolah kata modern tersusun atas paket XML terkompresi yang menyimpan teks paragraf, properti "
        "huruf, serta aset gambar didalam direktori internal. Pembacaan langsung struktur XML memungkinkan "
        "pemetaan format tanpa merusak konfigurasi halaman asli.",
    )

    # BAB III
    add_messy_p(doc, "BAB III METODOLOGI PENELITIAN", bold=False)
    add_messy_p(doc, "3.1 Tempat dan Waktu Penelitian", bold=False)
    add_messy_p(
        doc,
        "Praktek perancangan dan pengujian perangkat lunak dilaksanakan pada lingkungan Program Studi S1 Teknik "
        "Informatika Universitas Sam Ratulangi.",
    )

    add_messy_p(doc, "3.2 Tahapan Pengembangan Sistem", bold=False)
    add_messy_p(
        doc,
        "Pengembangan sistem menerapkan tehnik prototipe bertahap karna setiap modul membutuhkan evaluasi berulang "
        "bersama pengguna. Data uji diambil diri dokumen laporan mahasiswa agar model dapat mengukur metrik "
        "accuracy, precision, dan recall secara objektif.",
    )

    if IMG_1.exists():
        p_img1 = doc.add_paragraph()
        p_img1.add_run().add_picture(str(IMG_1), width=Inches(4.3))
    add_messy_p(doc, "Gambar 3.1. Ilustrasi matriks pengujian klasifikasi struktur blok dokumen")

    # BAB IV
    add_messy_p(doc, "BAB IV HASIL DAN PEMBAHASAN", bold=False)
    add_messy_p(doc, "4.1 Hasil Implementasi Sistem", bold=False)
    add_messy_p(
        doc,
        "Seluruh fungsi unggah dokumen mentah, layar review interaktif, dan mesin injeksi ke dalam master template "
        "telah di uji menggunakan framework modern berbasis TypeScript dan Python. Hasil eksekusi menampilkan "
        "kwalitas tata letak yang seragam pada seluruh halaman.",
    )

    if IMG_2.exists():
        p_img2 = doc.add_paragraph()
        p_img2.add_run().add_picture(str(IMG_2), width=Inches(4.5))
    add_messy_p(doc, "Gambar 4.1. Grafik perbandingan metrik evaluasi kinerja modul lokal")

    add_messy_p(doc, "4.2 Hasil Pengujian Fungsional", bold=False)
    add_messy_p(
        doc,
        "Pengujian blackbox dilakukan untuk memastikan seluruh alur mulai dari autentikasi pengguna hingga "
        "pengunduhan berkas akhir berjalan sesuai rancangan.",
    )
    add_messy_p(doc, "Tabel 4.1. Ringkasan skenario pengujian fungsional aplikasi")
    tbl = doc.add_table(rows=4, cols=3)
    tbl_data = [
        ["No", "Skenario Pengujian", "Hasil yang Diharapkan"],
        ["1", "Autentikasi Mahasiswa & Admin", "Masuk sesuai hak akses"],
        ["2", "Ekstraksi & Klasifikasi Blok", "Judul bab, paragraf, dan tabel terbaca"],
        ["3", "Injeksi ke Template KTIS", "Hasil sesuai A4 margin 4-3-3-3 cm"],
    ]
    for r_idx, row_vals in enumerate(tbl_data):
        for c_idx, val in enumerate(row_vals):
            p_cell = tbl.cell(r_idx, c_idx).paragraphs[0]
            r_cell = p_cell.add_run(val)
            r_cell.font.name = "Calibri"
            r_cell.font.size = Pt(10)

    add_messy_p(doc, "4.3 Pembahasan", bold=False)
    add_messy_p(
        doc,
        "Berdasarkan hasil pengujian menyeluruh yang dilakukan pada berbagai sampel berkas naskah mentah mahasiswa "
        "dengan variasi tata letak acak, penggabungan klasifikasi struktur lokal berbasis mesin vektor pendukung "
        "dan pemeriksaan ejaan statistik terbukti mampu meningkatkan kepatuhan dokumen terhadap pedoman KTIS serta "
        "menekan kesalahan penulisan kata baku maupun istilah asing secara konsisten sebelum diserahkan kepada pembimbing.",
    )

    # BAB V
    add_messy_p(doc, "BAB V PENUTUP", bold=False)
    add_messy_p(doc, "5.1 Kesimpulan", bold=False)
    add_messy_p(
        doc,
        "Aplikasi web generator format dokumen karya tulis ilmiah berhasil di bangun dengan memadukan ekstraksi "
        "OOXML, model pembelajaran mesin lokal, dan mekanisme validasi interaktif pengguna.",
    )

    add_messy_p(doc, "5.2 Saran", bold=False)
    add_messy_p(
        doc,
        "Pengembangan lanjutan dapat memperluas dataset pelatihan dengan variasi format tabel kompleks serta "
        "menambah dukungan multi-template untuk kebutuhan jurnal ilmiah.",
    )

    # DAFTAR PUSTAKA
    add_messy_p(doc, "Daftar Pustaka", bold=False)
    add_messy_p(
        doc,
        "Brooke, J. (1996). SUS: A quick and dirty usability scale. In Usability Evaluation in Industry (pp. 189-194). Taylor & Francis.",
    )
    add_messy_p(
        doc,
        "Damerau, F. J. (1964). A technique for computer detection and correction of spelling errors. Communications of the ACM, 7(3), 171-176.",
    )
    add_messy_p(
        doc,
        "Ecma International. (2021). ECMA-376: Office Open XML File Formats (5th ed.). Ecma International.",
    )
    add_messy_p(
        doc,
        "Pressman, R. S., & Maxim, B. R. (2020). Software Engineering: A Practitioner's Approach (9th ed.). McGraw-Hill Education.",
    )

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(OUT_PATH))
    print("Generated realistic Semhas test file:", OUT_PATH)


if __name__ == "__main__":
    main()
