import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { DictionaryType, JobStatus } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { runAcademicAudit } from "@/lib/academic-audit";
import { extractParagraphBlocks, injectIntoMasterTemplate } from "@/lib/ooxml";
import type { CorrectionSuggestion, ReviewedBlock, ThesisMetadata } from "@/lib/ooxml";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const { id } = await context.params;
  const job = await prisma.documentJob.findUnique({ where: { id } });
  if (!job || (job.userId !== user.id && user.role !== "ADMIN")) {
    return NextResponse.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });
  }

  try {
    const body = (await req.json()) as {
      blocks: ReviewedBlock[];
      corrections: CorrectionSuggestion[];
      metadata?: ThesisMetadata | null;
    };

    const activeTemplate =
      (job.templateId
        ? await prisma.masterTemplate.findUnique({ where: { id: job.templateId } })
        : null) ?? (await prisma.masterTemplate.findFirst({ where: { isActive: true } }));

    if (!activeTemplate) {
      return NextResponse.json(
        { error: "Belum ada Master Template KTIS aktif di sistem." },
        { status: 400 }
      );
    }

    const tplAbs = path.join(process.cwd(), activeTemplate.filePath);
    if (!fs.existsSync(tplAbs)) {
      return NextResponse.json(
        { error: `Berkas template tidak ditemukan: ${activeTemplate.fileName}` },
        { status: 500 }
      );
    }

    const rawAbs = path.join(process.cwd(), job.originalFilePath);
    if (!fs.existsSync(rawAbs)) {
      return NextResponse.json(
        { error: "Berkas asli tidak ditemukan di penyimpanan." },
        { status: 404 }
      );
    }

    const [extracted, foreignRows] = await Promise.all([
      extractParagraphBlocks(fs.readFileSync(rawAbs)),
      prisma.dictionaryWord.findMany({
        where: { type: DictionaryType.ISTILAH_ASING },
        select: { word: true },
      }),
    ]);

    const tplBuf = fs.readFileSync(tplAbs);
    const foreignWords = foreignRows.map((r) => r.word);

    const injected = await injectIntoMasterTemplate(
      tplBuf,
      body.blocks,
      body.corrections,
      extracted.images,
      body.metadata ?? null,
      foreignWords
    );

    const refreshedAcademic = runAcademicAudit(body.blocks);

    const genDir = path.join(process.cwd(), "storage", "generated");
    fs.mkdirSync(genDir, { recursive: true });
    const baseName = path.basename(job.originalFileName, ".docx").replace(/[^a-zA-Z0-9._-]/g, "_");
    const generatedFileName = `KTIS_${baseName}.docx`;
    const diskFileName = `${job.id}_${generatedFileName}`;
    const genAbs = path.join(genDir, diskFileName);
    fs.writeFileSync(genAbs, injected.buffer);

    const updated = await prisma.documentJob.update({
      where: { id: job.id },
      data: {
        status: JobStatus.GENERATED,
        templateId: activeTemplate.id,
        metadataJson: body.metadata ? JSON.stringify(body.metadata) : job.metadataJson,
        academicAuditJson: JSON.stringify(refreshedAcademic),
        structureBlocksJson: JSON.stringify(body.blocks),
        correctionsJson: JSON.stringify(body.corrections),
        layoutCheckJson: JSON.stringify(injected.layoutChecks),
        generatedFileName,
        generatedFilePath: path.relative(process.cwd(), genAbs),
        finalCompliance: 100,
      },
      select: {
        id: true,
        originalFileName: true,
        generatedFileName: true,
        status: true,
        initialCompliance: true,
        finalCompliance: true,
        blockCount: true,
        correctionCount: true,
      },
    });

    const changedBlocks = body.blocks.filter(
      (b) => !b.hasTable && b.text.trim().length >= 3 && b.selectedLabel !== b.predictedLabel
    );
    let feedbackCapturedCount = 0;
    if (changedBlocks.length > 0) {
      await prisma.trainingFeedback.createMany({
        data: changedBlocks.map((b) => ({
          text: b.text.trim(),
          predictedLabel: b.predictedLabel,
          correctedLabel: b.selectedLabel,
          isBold: Boolean(b.isBold),
          isCenter: Boolean(b.isCenter),
          sourceJobId: job.id,
          usedInTraining: false,
        })),
      });
      feedbackCapturedCount = changedBlocks.length;
    }

    return NextResponse.json({
      job: updated,
      layoutChecks: injected.layoutChecks,
      academicAudit: refreshedAcademic,
      feedbackCapturedCount,
      stats: {
        injectedBlocksCount: injected.injectedBlocksCount,
        injectedImagesCount: injected.injectedImagesCount,
        injectedTablesCount: injected.injectedTablesCount,
        textFixesApplied: injected.textFixesApplied,
        italicTagsApplied: injected.italicTagsApplied,
      },
    });
  } catch (err) {
    console.error("Generate DOCX error:", err);
    const msg = err instanceof Error ? err.message : "Gagal membentuk dokumen KTIS.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
