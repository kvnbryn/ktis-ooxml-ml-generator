import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { extractParagraphBlocks, injectIntoMasterTemplate } from "../src/lib/ooxml";
import { runAcademicAudit } from "../src/lib/academic-audit";
import type { CorrectionSuggestion, KtisClassLabel, ReviewedBlock, ThesisMetadata } from "../src/lib/ooxml";

async function main() {
  const root = process.cwd();
  const rawPath = path.join(root, "outputs", "Uji_Naskah_Mentah_Semhas_KTIS_v2.docx");
  const tplPath = path.join(root, "storage", "templates", "KTIS_MSW_A4.docx");
  const outPath = path.join(root, "storage", "generated", "test_upgraded_output.docx");

  const extracted = await extractParagraphBlocks(fs.readFileSync(rawPath));
  console.log("Extracted blocks:", extracted.blocks.length, "Images:", extracted.images.length, "Tables:", extracted.audit.totalTables);

  const pyBin = path.join(root, "ml-service", ".venv", "Scripts", "python.exe");
  const payload = JSON.stringify({ blocks: extracted.blocks });
  const pyOut = execFileSync(
    pyBin,
    [
      "-c",
      [
        "import sys, json",
        "sys.path.insert(0, r'ml-service')",
        "from fastapi.testclient import TestClient",
        "from main import app",
        "req = json.loads(sys.stdin.read())",
        "print(json.dumps(TestClient(app).post('/analyze', json=req).json()))",
      ].join("\n"),
    ],
    { input: payload, encoding: "utf-8" }
  );
  const mlRes = JSON.parse(pyOut) as {
    blocks: Array<{
      index: number;
      text: string;
      predictedLabel: KtisClassLabel;
      confidence: number;
      isBold: boolean;
      isCenter: boolean;
      hasImage: boolean;
      hasTable?: boolean;
    }>;
    corrections: Array<Omit<CorrectionSuggestion, "id" | "accepted">>;
  };

  const reviewedBlocks: ReviewedBlock[] = mlRes.blocks.map((b, i) => ({
    ...b,
    selectedLabel: b.predictedLabel,
    imageRefIds: extracted.blocks[i]?.imageRefIds ?? [],
    hasTable: extracted.blocks[i]?.hasTable ?? false,
    tableData: extracted.blocks[i]?.tableData,
  }));

  const academic = runAcademicAudit(reviewedBlocks);
  console.log("Academic Audit:", {
    missingChapters: academic.missingChapters,
    unmatchedCitations: academic.unmatchedCitations,
    longSentencesCount: academic.longSentencesCount,
    captionSequenceOk: academic.captionSequenceOk,
  });

  const corrections: CorrectionSuggestion[] = mlRes.corrections.map((c, idx) => ({
    ...c,
    id: `c-${idx}`,
    accepted: c.type !== "TYPO" || (c.candidates[0]?.distance ?? 1) <= 1,
  }));

  const metadata: ThesisMetadata = {
    judul: "Rancang Bangun Aplikasi Web Generator Format Dokumen Karya Tulis Ilmiah dengan Koreksi Ejaan Berbasis Machine Learning dan OOXML",
    bentuk: "Prototipe",
    namaMahasiswa: "Kevin Bryan Kalengkongan",
    nim: "220211060166",
    programStudi: "S1 Teknik Informatika",
    jurusan: "Teknik Elektro",
    pembimbing1: "Ir. Yaulie D.Y. Rindengan, S.T., M.Sc., M.M.",
    nipPembimbing1: "197501282002121002",
    pembimbing2: "",
    nipPembimbing2: "",
    abstrakId: "Penelitian ini mengembangkan aplikasi web generator format karya tulis ilmiah dengan koreksi ejaan lokal berbasis Machine Learning dan manipulasi OOXML.",
    kataKunciId: "Karya Tulis Ilmiah, Koreksi Ejaan, Machine Learning, OOXML",
    abstrakEn: "This study develops a web-based scientific document format generator with local Machine Learning spelling correction and OOXML manipulation.",
    kataKunciEn: "Scientific Paper, Spelling Correction, Machine Learning, OOXML",
    tahun: "2026",
  };

  const injected = await injectIntoMasterTemplate(
    fs.readFileSync(tplPath),
    reviewedBlocks,
    corrections,
    extracted.images,
    metadata
  );

  fs.writeFileSync(outPath, injected.buffer);
  console.log("Saved upgraded DOCX:", outPath, {
    blocks: injected.injectedBlocksCount,
    images: injected.injectedImagesCount,
    tables: injected.injectedTablesCount,
    fixes: injected.textFixesApplied,
    italics: injected.italicTagsApplied,
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
