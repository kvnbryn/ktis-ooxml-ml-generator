import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Tidak terautentikasi." }, { status: 401 });
  }

  const templates = await prisma.masterTemplate.findMany({
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    include: { uploadedBy: { select: { name: true } } },
  });
  return NextResponse.json({ templates });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Hanya Admin yang dapat mengunggah Master Template." }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const name = String(formData.get("name") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const setActive = String(formData.get("setActive") ?? "true") === "true";

    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".docx")) {
      return NextResponse.json({ error: "Unggah berkas template .docx yang valid." }, { status: 400 });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const zip = await JSZip.loadAsync(buf);
    if (!zip.file("word/document.xml") || !zip.file("word/styles.xml")) {
      return NextResponse.json(
        { error: "Berkas bukan template OOXML Word yang valid." },
        { status: 400 }
      );
    }

    const tplDir = path.join(process.cwd(), "storage", "templates");
    fs.mkdirSync(tplDir, { recursive: true });
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const diskName = `${Date.now()}-${crypto.randomUUID().slice(0, 6)}-${safeName}`;
    const absPath = path.join(tplDir, diskName);
    fs.writeFileSync(absPath, buf);

    if (setActive) {
      await prisma.masterTemplate.updateMany({ data: { isActive: false } });
    }

    const created = await prisma.masterTemplate.create({
      data: {
        name: name || file.name.replace(/\.docx$/i, ""),
        fileName: file.name,
        filePath: path.relative(process.cwd(), absPath),
        description: description || "Master template unggahan Admin",
        isActive: setActive,
        uploadedById: user.id,
      },
    });

    return NextResponse.json({ template: created }, { status: 201 });
  } catch (err) {
    console.error("Upload template error:", err);
    return NextResponse.json({ error: "Gagal menyimpan Master Template." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = (await req.json()) as { id?: string };
  if (!id) {
    return NextResponse.json({ error: "ID template wajib diisi." }, { status: 400 });
  }

  await prisma.masterTemplate.updateMany({ data: { isActive: false } });
  const updated = await prisma.masterTemplate.update({
    where: { id },
    data: { isActive: true },
  });

  return NextResponse.json({ template: updated });
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID template wajib diisi." }, { status: 400 });
  }

  const tpl = await prisma.masterTemplate.findUnique({ where: { id } });
  if (!tpl) {
    return NextResponse.json({ error: "Template tidak ditemukan." }, { status: 404 });
  }
  if (tpl.isActive) {
    return NextResponse.json(
      { error: "Tidak dapat menghapus template yang sedang aktif." },
      { status: 400 }
    );
  }

  const abs = path.join(process.cwd(), tpl.filePath);
  if (fs.existsSync(abs)) {
    fs.unlinkSync(abs);
  }
  await prisma.masterTemplate.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
