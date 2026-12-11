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
  const job = await prisma.documentJob.findUnique({
    where: { id },
    include: { template: { select: { id: true, name: true, fileName: true } } },
  });

  if (!job || (job.userId !== user.id && user.role !== "ADMIN")) {
    return NextResponse.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });
  }

  return NextResponse.json({
    job: {
      id: job.id,
      originalFileName: job.originalFileName,
      generatedFileName: job.generatedFileName,
      status: job.status,
      initialCompliance: job.initialCompliance,
      finalCompliance: job.finalCompliance,
      blockCount: job.blockCount,
      correctionCount: job.correctionCount,
      template: job.template,
      createdAt: job.createdAt,
    },
    audit: job.initialAuditJson ? JSON.parse(job.initialAuditJson) : null,
    academicAudit: job.academicAuditJson ? JSON.parse(job.academicAuditJson) : null,
    metadata: job.metadataJson ? JSON.parse(job.metadataJson) : null,
    blocks: job.structureBlocksJson ? JSON.parse(job.structureBlocksJson) : [],
    corrections: job.correctionsJson ? JSON.parse(job.correctionsJson) : [],
    layoutChecks: job.layoutCheckJson ? JSON.parse(job.layoutCheckJson) : null,
  });
}

export async function DELETE(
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

  for (const relPath of [job.originalFilePath, job.generatedFilePath]) {
    if (relPath) {
      const abs = path.join(process.cwd(), relPath);
      if (fs.existsSync(abs)) {
        try {
          fs.unlinkSync(abs);
        } catch {
          // ignore
        }
      }
    }
  }

  await prisma.documentJob.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
