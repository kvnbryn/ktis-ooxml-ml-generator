import { DictionaryType } from "@prisma/client";
import { prisma } from "./prisma";
import type {
  ClassProbability,
  CorrectionSuggestion,
  ExtractedBlock,
  KtisClassLabel,
  XmlFeatureBreakdown,
} from "./ooxml";

const ML_URL = process.env.ML_SERVICE_URL || "http://127.0.0.1:8001";

export interface MlAnalyzeResponse {
  totalBlocks: number;
  blocks: Array<{
    index: number;
    text: string;
    predictedLabel: KtisClassLabel;
    confidence: number;
    classProbs?: ClassProbability[];
    xmlFeatures?: XmlFeatureBreakdown;
    isBold: boolean;
    isCenter: boolean;
    hasImage: boolean;
    hasTable?: boolean;
  }>;
  corrections: Array<Omit<CorrectionSuggestion, "id" | "accepted">>;
  summary: {
    typoCount: number;
    tidakBakuCount: number;
    morfosintaksisCount: number;
    realWordCount: number;
    istilahAsingCount: number;
  };
}

export async function checkMlHealth(): Promise<{ online: boolean; details?: Record<string, unknown> }> {
  try {
    const res = await fetch(`${ML_URL}/health`, {
      method: "GET",
      signal: AbortSignal.timeout(2000),
      cache: "no-store",
    });
    if (!res.ok) return { online: false };
    const details = (await res.json()) as Record<string, unknown>;
    return { online: true, details };
  } catch {
    return { online: false };
  }
}

export async function fetchMlEvaluation(): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(`${ML_URL}/evaluation`, {
      method: "GET",
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function analyzeWithLocalMl(blocks: ExtractedBlock[]): Promise<MlAnalyzeResponse> {
  const customWords = await prisma.dictionaryWord.findMany({
    where: { source: { not: "SEED" } },
  });

  const extraKbbi: string[] = [];
  const extraTidakBaku: Record<string, string> = {};
  const extraForeign: string[] = [];

  for (const w of customWords) {
    if (w.type === DictionaryType.KBBI_BAKU) extraKbbi.push(w.word);
    else if (w.type === DictionaryType.TIDAK_BAKU && w.replacement) {
      extraTidakBaku[w.word] = w.replacement;
    } else if (w.type === DictionaryType.ISTILAH_ASING) extraForeign.push(w.word);
  }

  const res = await fetch(`${ML_URL}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      blocks: blocks.map((b) => ({
        index: b.index,
        text: b.text,
        isBold: b.isBold,
        isCenter: b.isCenter,
        italicWords: b.italicWords,
        hasImage: b.hasImage,
        hasTable: b.hasTable,
      })),
      dictionaries: {
        extraKbbi,
        extraTidakBaku,
        extraForeign,
      },
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Layanan Machine Learning lokal gagal merespons (${res.status}): ${errText}`);
  }

  return (await res.json()) as MlAnalyzeResponse;
}
