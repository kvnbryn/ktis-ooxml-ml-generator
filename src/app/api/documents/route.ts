import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { JobStatus } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { runAcademicAudit } from "@/lib/academic-audit";
import { analyzeWithLocalMl } from "@/lib/ml-client";
import { extractParagraphBlocks } from "@/lib/ooxml";
import type { CorrectionSuggestion, ReviewedBlock, ThesisMetadata } from "@/lib/ooxml";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const jobs = await prisma.documentJob.findMany({
    where: user.role === "ADMIN" ? {} : { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true,
      originalFileName: true,
      generatedFileName: true,
      status: true,
      initialCompliance: true,
      finalCompliance: true,
      blockCount: true,
      correctionCount: true,
      createdAt: true,
      updatedAt: true,
      template: { select: { id: true, name: true } },
    },
  });

  return NextResponse.json({ jobs });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Berkas .docx wajib diunggah." }, { status: 400 });
    }

    if (!file.name.toLowerCase().endsWith(".docx")) {
      return NextResponse.json(
        { error: "Format tidak didukung. Unggah berkas Microsoft Word (.docx) yang dapat disunting." },
        { status: 400 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const rawBuf = Buffer.from(arrayBuf);
    if (rawBuf.length === 0 || rawBuf.length > 25 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran berkas tidak valid (maksimum 25 MB)." },
        { status: 400 }
      );
    }

    const uploadsDir = path.join(process.cwd(), "storage", "uploads");
    fs.mkdirSync(uploadsDir, { recursive: true });
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;
    const savedPath = path.join(uploadsDir, uniqueName);
    fs.writeFileSync(savedPath, rawBuf);

    // Stage A: OOXML Extraction (paragraphs, images, tables) & Layout Audit
    const extracted = await extractParagraphBlocks(rawBuf);
    if (extracted.blocks.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada isi naskah yang terbaca di dalam berkas .docx tersebut." },
        { status: 400 }
      );
    }

    // Stage B: Local Python ML (TF-IDF + SVM) & NLP (Damerau-Levenshtein + Bigram N-Gram)
    const mlRes = await analyzeWithLocalMl(extracted.blocks);

    const activeTemplate = await prisma.masterTemplate.findFirst({
      where: { isActive: true },
    });

    const reviewedBlocks: ReviewedBlock[] = mlRes.blocks.map((b, idx) => ({
      index: b.index,
      text: b.text,
      predictedLabel: b.predictedLabel,
      selectedLabel: b.predictedLabel,
      confidence: b.confidence,
      classProbs: b.classProbs,
      xmlFeatures: b.xmlFeatures,
      isBold: b.isBold,
      isCenter: b.isCenter,
      hasImage: b.hasImage,
      imageRefIds: extracted.blocks[idx]?.imageRefIds ?? [],
      hasTable: extracted.blocks[idx]?.hasTable ?? false,
      tableData: extracted.blocks[idx]?.tableData,
    }));

    const suggestions: CorrectionSuggestion[] = mlRes.corrections.map((c, idx) => ({
      ...c,
      id: `sugg-${idx}-${c.blockIndex}-${c.start}`,
      accepted: c.type !== "TYPO" || (c.candidates[0]?.distance ?? 1) <= 1,
    }));

    // Stage C: Academic Completeness, Caption Sequence, Citation Cross-Check & Long-Sentence Audit
    const academicAudit = runAcademicAudit(reviewedBlocks);

    const defaultMetadata: ThesisMetadata = {
      judul: "",
      bentuk: "Prototipe",
      namaMahasiswa: user.name,
      nim: user.nimOrNip,
      programStudi: "S1 Teknik Informatika",
      jurusan: "Teknik Elektro",
      pembimbing1: "Ir. Yaulie D.Y. Rindengan, S.T., M.Sc., M.M.",
      nipPembimbing1: "197501282002121002",
      pembimbing2: "",
      nipPembimbing2: "",
      abstrakId: "",
      kataKunciId: "",
      abstrakEn: "",
      kataKunciEn: "",
      tahun: String(new Date().getFullYear()),
    };

    const job = await prisma.documentJob.create({
      data: {
        userId: user.id,
        templateId: activeTemplate?.id ?? null,
        originalFileName: file.name,
        originalFilePath: path.relative(process.cwd(), savedPath),
        status: JobStatus.ANALYZED,
        initialAuditJson: JSON.stringify(extracted.audit),
        academicAuditJson: JSON.stringify(academicAudit),
        metadataJson: JSON.stringify(defaultMetadata),
        structureBlocksJson: JSON.stringify(reviewedBlocks),
        correctionsJson: JSON.stringify(suggestions),
        initialCompliance: extracted.audit.complianceScore,
        blockCount: reviewedBlocks.length,
        correctionCount: suggestions.length,
      },
    });

    return NextResponse.json({
      job: {
        id: job.id,
        originalFileName: job.originalFileName,
        status: job.status,
        initialCompliance: job.initialCompliance,
        blockCount: job.blockCount,
        correctionCount: job.correctionCount,
      },
      audit: extracted.audit,
      academicAudit,
      metadata: defaultMetadata,
      blocks: reviewedBlocks,
      corrections: suggestions,
      summary: mlRes.summary,
    });
  } catch (err) {
    console.error("Upload/Analyze error:", err);
    const msg = err instanceof Error ? err.message : "Gagal menganalisis dokumen .docx.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
