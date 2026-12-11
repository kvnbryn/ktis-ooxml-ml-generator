import { NextRequest, NextResponse } from "next/server";
import { DictionaryType } from "@prisma/client";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const typeParam = req.nextUrl.searchParams.get("type") as DictionaryType | null;
  const search = (req.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();

  const where: { type?: DictionaryType; word?: { contains: string } } = {};
  if (typeParam && Object.values(DictionaryType).includes(typeParam)) {
    where.type = typeParam;
  }
  if (search) {
    where.word = { contains: search };
  }

  const [words, counts] = await Promise.all([
    prisma.dictionaryWord.findMany({
      where,
      orderBy: [{ source: "asc" }, { word: "asc" }],
      take: 120,
    }),
    prisma.dictionaryWord.groupBy({
      by: ["type"],
      _count: { _all: true },
    }),
  ]);

  return NextResponse.json({ words, counts });
}

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const body = (await req.json()) as {
    word?: string;
    replacement?: string;
    type?: DictionaryType;
  };

  const word = (body.word ?? "").trim().toLowerCase();
  const replacement = (body.replacement ?? "").trim().toLowerCase() || null;
  const type = body.type;

  if (!word || !type || !Object.values(DictionaryType).includes(type)) {
    return NextResponse.json({ error: "Kata dan kategori kamus wajib diisi." }, { status: 400 });
  }
  if (type === DictionaryType.TIDAK_BAKU && !replacement) {
    return NextResponse.json(
      { error: "Kata pengganti baku wajib diisi untuk kategori Kata Tidak Baku." },
      { status: 400 }
    );
  }

  const saved = await prisma.dictionaryWord.upsert({
    where: { word_type: { word, type } },
    update: { replacement, source: "ADMIN" },
    create: { word, replacement, type, source: "ADMIN" },
  });

  return NextResponse.json({ word: saved }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "ID kata wajib diisi." }, { status: 400 });
  }

  await prisma.dictionaryWord.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
