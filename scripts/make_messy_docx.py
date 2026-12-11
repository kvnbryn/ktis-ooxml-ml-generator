"""Create a realistic messy/chaotic raw student .docx file to test Stage 3 OOXML extraction & injection."""
from pathlib import Path
import docx
from docx.shared import Inches, Pt

ROOT = Path(__file__).resolve().parents[1]
OUT_RAW = ROOT / "storage" / "uploads" / "sample_messy_student.docx"
SAMPLE_IMG = ROOT / "ml-service" / "artifacts" / "chart2_confusion_matrix_svm.png"
OUT_RAW.parent.mkdir(parents=True, exist_ok=True)

doc = docx.Document()
sec = doc.sections[0]
# Intentionally wrong paper size (Letter) and wrong margins (2.0 cm all around)
sec.page_width = Inches(8.5)
sec.page_height = Inches(11.0)
sec.left_margin = Inches(0.8)
sec.top_margin = Inches(0.8)
sec.right_margin = Inches(0.8)
sec.bottom_margin = Inches(0.8)

normal = doc.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(11)

lines = [
    "BAB I PENDAHULUAN",
    "1.1 Latar Belakang",
    (
        "Dalam peneltiian ini penulis melakukan analisa kebutuhan tata tulis dokumen karya tulis ilmiah "
        "secara efektip tanpa menggunakan API eksternal. Aplikasi berbasis web tersebut di buat memakai "
        "framework modern dan metode machine learning agar mahasiswa dapat merapikan laporan langsung dirumah."
    ),
    "1.2 Rumusan Masalah",
    (
        "Bagaimana menerapkan algoritma klasifikasi struktur blok dan koreksi ejaan bahasa Indonesia "
        "menggunakan dataset lokal serta menyuntikkan hasilnya ke dalam template resmi secara konsisten."
    ),
]

for line in lines:
    p = doc.add_paragraph(line)
    p.runs[0].font.name = "Calibri"
    p.runs[0].font.size = Pt(11)

if SAMPLE_IMG.exists():
    p_img = doc.add_paragraph()
    p_img.add_run().add_picture(str(SAMPLE_IMG), width=Inches(4.5))

doc.add_paragraph("Gambar 1.1. Ilustrasi matriks pengujian klasifikasi struktur sistem")
doc.add_paragraph("BAB II LANDASAN TEORI")
doc.add_paragraph("2.1 Kajian Pustaka")
doc.add_paragraph(
    "Berdasarkan metoda penelitian terdahulu, sistem ekstraksi struktur OOXML dapat dipadukan dengan "
    "model klasifikasi statistik guna menjaga konsistensi margin dan layout dokumen ilmiah."
)
doc.add_paragraph("Daftar Pustaka")
doc.add_paragraph(
    "Damerau, F. J. (1964). A technique for computer detection and correction of spelling errors. Communications of the ACM, 7(3), 171-176."
)
doc.add_paragraph(
    "Ecma International. (2021). ECMA-376: Office Open XML File Formats (5th ed.). Ecma International."
)

doc.save(str(OUT_RAW))
print("Created messy sample input:", OUT_RAW)
