import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { extractParagraphBlocks, injectIntoMasterTemplate } from "../src/lib/ooxml";
import type { CorrectionSuggestion, KtisClassLabel, ReviewedBlock } from "../src/lib/ooxml";

async function main() {
  const root = process.cwd();
  const messyPath = path.join(root, "storage", "uploads", "sample_messy_student.docx");
  const tplPath = path.join(root, "storage", "templates", "KTIS_MSW_A4.docx");
  const outPath = path.join(root, "storage", "generated", "test_stage3_output.docx");

  // 1. Extract blocks & images + initial KTIS audit
  const rawBuffer = fs.readFileSync(messyPath);
  const extracted = await extractParagraphBlocks(rawBuffer);

  console.log("=== INITIAL COMPLIANCE AUDIT ===");
  console.log("Score:", extracted.audit.complianceScore + "%");
  console.log("Paper:", extracted.audit.paperSizeObserved);
  console.log("Margins (cm):", extracted.audit.marginsCmObserved);
  console.log("Primary font:", extracted.audit.primaryFontObserved, extracted.audit.primarySizePtObserved);
  console.log("Extracted blocks:", extracted.blocks.length, "| Extracted images:", extracted.images.length);

  // 2. Analyze via Python FastAPI TestClient helper (without needing a background server yet)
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
        "res = TestClient(app).post('/analyze', json=req).json()",
        "print(json.dumps(res))",
      ].join("\n"),
    ],
    { input: payload, encoding: "utf-8" }
  );
  const mlResult = JSON.parse(pyOut) as {
    blocks: Array<{
      index: number;
      text: string;
      predictedLabel: KtisClassLabel;
      confidence: number;
      isBold: boolean;
      isCenter: boolean;
      hasImage: boolean;
    }>;
    corrections: Array<Omit<CorrectionSuggestion, "id" | "accepted">>;
  };

  console.log("\n=== ML STRUCTURE PREDICTIONS ===");
  for (const b of mlResult.blocks) {
    console.log(`  [${b.index}] ${b.predictedLabel} (${Math.round(b.confidence * 100)}%) img=${b.hasImage} :: ${b.text.slice(0, 60)}`);
  }

  console.log("\n=== NLP CORRECTIONS DETECTED ===");
  for (const c of mlResult.corrections) {
    console.log(`  [${c.type}] "${c.original}" -> "${c.suggestion}" (conf=${c.confidence})`);
  }

  const reviewedBlocks: ReviewedBlock[] = mlResult.blocks.map((b, i) => ({
    ...b,
    selectedLabel: b.predictedLabel,
    imageRefIds: extracted.blocks[i]?.imageRefIds ?? [],
  }));

  const acceptedCorrections: CorrectionSuggestion[] = mlResult.corrections.map((c, idx) => ({
    ...c,
    id: `corr-${idx}`,
    accepted: true,
  }));

  // 3. Inject into official KTIS master template
  const tplBuffer = fs.readFileSync(tplPath);
  const injected = await injectIntoMasterTemplate(
    tplBuffer,
    reviewedBlocks,
    acceptedCorrections,
    extracted.images
  );

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, injected.buffer);

  console.log("\n=== OOXML INJECTION SUMMARY ===");
  console.log("Saved:", outPath, `(${injected.buffer.length} bytes)`);
  console.log(
    `Blocks=${injected.injectedBlocksCount}, Images=${injected.injectedImagesCount}, ` +
      `TextFixes=${injected.textFixesApplied}, ItalicTags=${injected.italicTagsApplied}`
  );
  for (const chk of injected.layoutChecks) {
    console.log(`  [${chk.status}] ${chk.parameter}: ${chk.detail}`);
  }
}

main().catch((err) => {
  console.error("Stage 3 test failed:", err);
  process.exit(1);
});
