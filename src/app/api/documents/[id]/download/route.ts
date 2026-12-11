import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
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

  if (!job.generatedFilePath || !job.generatedFileName) {
    return NextResponse.json({ error: "Dokumen hasil belum di-generate." }, { status: 400 });
  }

  const abs = path.join(process.cwd(), job.generatedFilePath);
  if (!fs.existsSync(abs)) {
    return NextResponse.json({ error: "Berkas hasil tidak tersedia di disk." }, { status: 404 });
  }

  const buffer = fs.readFileSync(abs);
  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${job.generatedFileName}"`,
    },
  });
}
