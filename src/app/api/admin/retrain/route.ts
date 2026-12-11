import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ML_URL = process.env.ML_SERVICE_URL || "http://127.0.0.1:8001";

const VALID_LABELS = new Set([
  "Judul Bab",
  "Sub-bab",
  "Sub-sub-bab",
  "Paragraf Isi",
  "Caption",
  "Daftar Pustaka",
]);

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const [pendingCount, totalFeedbackCount, trainingRuns, pendingList] = await Promise.all([
    prisma.trainingFeedback.count({ where: { usedInTraining: false } }),
    prisma.trainingFeedback.count(),
    prisma.modelTrainingRun.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
    }),
    user.role === "ADMIN"
      ? prisma.trainingFeedback.findMany({
          where: { usedInTraining: false },
          orderBy: { createdAt: "desc" },
          take: 30,
        })
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    pendingCount,
    totalFeedbackCount,
    pendingFeedback: pendingList,
    trainingRuns,
  });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Hanya Admin yang dapat melatih ulang model." },
      { status: 403 }
    );
  }

  try {
    let manualSample: {
      text?: string;
      label?: string;
      isBold?: boolean;
      isCenter?: boolean;
    } | null = null;

    try {
      const body = (await req.json()) as {
        manualSample?: { text?: string; label?: string; isBold?: boolean; isCenter?: boolean };
      };
      if (body?.manualSample) manualSample = body.manualSample;
    } catch {
      // Allow empty POST body
    }

    if (
      manualSample &&
      manualSample.text?.trim() &&
      manualSample.label &&
      VALID_LABELS.has(manualSample.label)
    ) {
      await prisma.trainingFeedback.create({
        data: {
          text: manualSample.text.trim(),
          predictedLabel: manualSample.label,
          correctedLabel: manualSample.label,
          isBold: Boolean(manualSample.isBold),
          isCenter: Boolean(manualSample.isCenter),
          usedInTraining: false,
        },
      });
    }

    const pending = await prisma.trainingFeedback.findMany({
      where: { usedInTraining: false },
      orderBy: { createdAt: "asc" },
    });

    const feedbackSamples = pending.map((f) => ({
      text: f.text,
      label: f.correctedLabel,
      isBold: f.isBold,
      isCenter: f.isCenter,
    }));

    const corpusParagraphs = pending
      .filter((f) => f.correctedLabel === "Paragraf Isi" && f.text.trim().length >= 40)
      .map((f) => f.text.trim());

    const mlRes = await fetch(`${ML_URL}/retrain`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedbackSamples, corpusParagraphs }),
      signal: AbortSignal.timeout(45000),
    });

    const mlData = await mlRes.json();
    if (!mlRes.ok) {
      return NextResponse.json(
        { error: mlData?.detail || "Layanan ML lokal gagal melatih ulang model." },
        { status: 500 }
      );
    }

    if (pending.length > 0) {
      await prisma.trainingFeedback.updateMany({
        where: { id: { in: pending.map((p) => p.id) } },
        data: { usedInTraining: true },
      });
    }

    const svm = mlData.report?.structure_classification;
    const spell = mlData.report?.spell_correction;

    const run = await prisma.modelTrainingRun.create({
      data: {
        feedbackUsedCount: pending.length,
        totalDatasetRows: Number(svm?.total_rows ?? 0),
        accuracyBefore:
          typeof mlData.accuracyBefore === "number" ? mlData.accuracyBefore : null,
        accuracyAfter: Number(svm?.metrics?.accuracy ?? 0),
        precisionAfter: Number(svm?.metrics?.precision_weighted ?? 0),
        recallAfter: Number(svm?.metrics?.recall_weighted ?? 0),
        f1After: Number(svm?.metrics?.f1_weighted ?? 0),
        spellAccuracyAfter: Number(spell?.metrics?.accuracy ?? 0),
        trainSeconds: Number(svm?.train_seconds ?? 0),
      },
    });

    return NextResponse.json({
      ok: true,
      usedCount: pending.length,
      run,
      report: mlData.report,
    });
  } catch (err) {
    console.error("Retrain API error:", err);
    const msg = err instanceof Error ? err.message : "Gagal melatih ulang model.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
