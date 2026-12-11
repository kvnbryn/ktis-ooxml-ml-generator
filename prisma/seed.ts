import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { DictionaryType, PrismaClient, UserRole } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const adminPasswordHash = await bcrypt.hash("AdminKTIS2026!", 10);
  const studentPasswordHash = await bcrypt.hash("KevinKTIS2026!", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@unsrat.ac.id" },
    update: { name: "Admin Prodi Informatika", role: UserRole.ADMIN },
    create: {
      name: "Admin Prodi Informatika",
      nimOrNip: "197501282002121002",
      email: "admin@unsrat.ac.id",
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: "kevin.kalengkongan@unsrat.ac.id" },
    update: { name: "Kevin Bryan Kalengkongan", role: UserRole.MAHASISWA },
    create: {
      name: "Kevin Bryan Kalengkongan",
      nimOrNip: "220211060166",
      email: "kevin.kalengkongan@unsrat.ac.id",
      passwordHash: studentPasswordHash,
      role: UserRole.MAHASISWA,
    },
  });

  const existingTemplate = await prisma.masterTemplate.findFirst({
    where: { fileName: "KTIS_MSW_A4.docx" },
  });

  if (!existingTemplate) {
    await prisma.masterTemplate.updateMany({
      data: { isActive: false },
    });
    await prisma.masterTemplate.create({
      data: {
        name: "Template Resmi KTIS FT UNSRAT (A4)",
        fileName: "KTIS_MSW_A4.docx",
        filePath: "storage/templates/KTIS_MSW_A4.docx",
        description:
          "Master template resmi Karya Tulis Ilmiah dan Skripsi Fakultas Teknik UNSRAT (kertas A4, margin 4-3-3-3 cm, Romawi & Arab).",
        isActive: true,
        uploadedById: admin.id,
      },
    });
  }

  // Sync SEED dictionaries from ml-service/data cleanly
  await prisma.dictionaryWord.deleteMany({ where: { source: "SEED" } });
  const dataDir = path.join(process.cwd(), "ml-service", "data");
  const tidakBakuPath = path.join(dataDir, "kata_tidak_baku.json");
  const istilahAsingPath = path.join(dataDir, "istilah_asing.txt");
  const kbbiPath = path.join(dataDir, "kbbi_words.txt");

  if (fs.existsSync(tidakBakuPath)) {
    const rawMap = JSON.parse(fs.readFileSync(tidakBakuPath, "utf-8")) as Record<string, string>;
    for (const [word, replacement] of Object.entries(rawMap)) {
      await prisma.dictionaryWord.upsert({
        where: { word_type: { word, type: DictionaryType.TIDAK_BAKU } },
        update: { replacement },
        create: { word, replacement, type: DictionaryType.TIDAK_BAKU, source: "SEED" },
      });
    }
  }

  if (fs.existsSync(istilahAsingPath)) {
    const foreignLines = fs
      .readFileSync(istilahAsingPath, "utf-8")
      .split(/\r?\n/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    for (const word of foreignLines) {
      await prisma.dictionaryWord.upsert({
        where: { word_type: { word, type: DictionaryType.ISTILAH_ASING } },
        update: {},
        create: { word, type: DictionaryType.ISTILAH_ASING, source: "SEED" },
      });
    }
  }

  if (fs.existsSync(kbbiPath)) {
    const kbbiLines = fs
      .readFileSync(kbbiPath, "utf-8")
      .split(/\r?\n/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    for (const word of kbbiLines) {
      await prisma.dictionaryWord.upsert({
        where: { word_type: { word, type: DictionaryType.KBBI_BAKU } },
        update: {},
        create: { word, type: DictionaryType.KBBI_BAKU, source: "SEED" },
      });
    }
  }

  const counts = await prisma.dictionaryWord.groupBy({
    by: ["type"],
    _count: { _all: true },
  });
  console.log("Seed completed successfully!");
  console.log("Dictionary counts:", counts);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
