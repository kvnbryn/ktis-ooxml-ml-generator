import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { fetchMlEvaluation } from "@/lib/ml-client";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const reportPath = path.join(process.cwd(), "ml-service", "artifacts", "evaluation_report.json");
  if (fs.existsSync(reportPath)) {
    const parsed = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
    return NextResponse.json(parsed);
  }

  const fromService = await fetchMlEvaluation();
  if (!fromService) {
    return NextResponse.json({ error: "Laporan evaluasi ML tidak ditemukan." }, { status: 404 });
  }
  return NextResponse.json(fromService);
}
