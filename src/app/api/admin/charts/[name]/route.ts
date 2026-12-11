import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

const ALLOWED_CHARTS = new Set([
  "chart1_dataset_distribution.png",
  "chart2_confusion_matrix_svm.png",
  "chart3_metrics_comparison.png",
  "chart4_spell_correction_eval.png",
]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ name: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const { name } = await context.params;
  if (!ALLOWED_CHARTS.has(name)) {
    return NextResponse.json({ error: "Grafik tidak tersedia." }, { status: 404 });
  }

  const imgPath = path.join(process.cwd(), "ml-service", "artifacts", name);
  if (!fs.existsSync(imgPath)) {
    return NextResponse.json({ error: "Berkas grafik tidak ditemukan." }, { status: 404 });
  }

  const buf = fs.readFileSync(imgPath);
  return new NextResponse(buf, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}
