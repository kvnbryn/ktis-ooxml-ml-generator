import type {
  AcademicAuditReport,
  AcademicIssueItem,
  ReviewedBlock,
} from "./ooxml/types";

const ROMAN_MAP: Record<string, number> = {
  I: 1,
  II: 2,
  III: 3,
  IV: 4,
  V: 5,
  VI: 6,
};

/**
 * Audit structural completeness, caption numbering sequence, citation vs bibliography matching,
 * and overly long sentences in Indonesian thesis manuscripts.
 */
export function runAcademicAudit(blocks: ReviewedBlock[]): AcademicAuditReport {
  const items: AcademicIssueItem[] = [];

  // 1. Check required KTIS Chapters (Bab I - Bab V + Daftar Pustaka)
  const foundChapters = new Set<number>();
  let hasDaftarPustaka = false;

  for (const b of blocks) {
    if (b.selectedLabel === "Judul Bab") {
      const low = b.text.toLowerCase();
      if (low.includes("daftar pustaka")) {
        hasDaftarPustaka = true;
      } else {
        const m = b.text.match(/^bab\s+([ivx0-9]+)/i);
        if (m) {
          const tok = m[1].toUpperCase();
          const num = ROMAN_MAP[tok] ?? (/^\d+$/.test(tok) ? Number(tok) : 0);
          if (num >= 1 && num <= 5) foundChapters.add(num);
        }
      }
    } else if (b.selectedLabel === "Daftar Pustaka") {
      hasDaftarPustaka = true;
    }
  }

  const missingChapters: string[] = [];
  for (let ch = 1; ch <= 5; ch++) {
    if (!foundChapters.has(ch)) missingChapters.push(`Bab ${ch}`);
  }
  if (!hasDaftarPustaka) missingChapters.push("Daftar Pustaka");

  items.push({
    category: "STRUKTUR_BAB",
    severity: missingChapters.length === 0 ? "ok" : "warning",
    title:
      missingChapters.length === 0
        ? "Struktur Bab I–V & Daftar Pustaka Lengkap"
        : `Ada Bagian Wajib yang Belum Terlihat (${missingChapters.join(", ")})`,
    detail:
      missingChapters.length === 0
        ? "Seluruh bab utama karya tulis ilmiah beserta daftar pustaka terdeteksi lengkap."
        : "Periksa kembali daftar bagian naskah apakah judul bab sudah sesuai atau belum tertulis.",
  });

  // 2. Caption numbering sequence (per chapter or sequential Gambar X.Y / Tabel X.Y)
  const figNums: Array<{ ch: number; seq: number; idx: number; raw: string }> = [];
  const tblNums: Array<{ ch: number; seq: number; idx: number; raw: string }> = [];

  for (const b of blocks) {
    if (b.selectedLabel === "Caption") {
      const mFig = b.text.match(/^gambar\s+(\d+)[.-](\d+)/i);
      if (mFig) {
        figNums.push({
          ch: Number(mFig[1]),
          seq: Number(mFig[2]),
          idx: b.index,
          raw: b.text.slice(0, 45),
        });
      }
      const mTbl = b.text.match(/^tabel\s+(\d+)[.-](\d+)/i);
      if (mTbl) {
        tblNums.push({
          ch: Number(mTbl[1]),
          seq: Number(mTbl[2]),
          idx: b.index,
          raw: b.text.slice(0, 45),
        });
      }
    }
  }

  let captionSequenceOk = true;
  for (const group of [
    { kind: "Gambar", list: figNums },
    { kind: "Tabel", list: tblNums },
  ]) {
    const byChap = new Map<number, number>();
    for (const item of group.list) {
      const expectedNext = (byChap.get(item.ch) ?? 0) + 1;
      if (item.seq !== expectedNext) {
        captionSequenceOk = false;
        items.push({
          category: "NOMOR_CAPTION",
          severity: "warning",
          title: `Urutan Nomor ${group.kind} Melompat (${item.ch}.${item.seq})`,
          detail: `Setelah nomor sebelumnya, seharusnya ${group.kind} ${item.ch}.${expectedNext}, namun tertulis "${item.raw}...".`,
          blockIndex: item.idx,
        });
      }
      byChap.set(item.ch, item.seq);
    }
  }
  if (captionSequenceOk) {
    items.push({
      category: "NOMOR_CAPTION",
      severity: "ok",
      title: `Urutan Nomor Gambar (${figNums.length}) & Tabel (${tblNums.length}) Berurutan`,
      detail: "Tidak ditemukan nomor gambar atau tabel yang melompat antar-bab.",
    });
  }

  // 3. Cross-check in-text APA citations `(Author, Year)` vs `Daftar Pustaka`
  const bibEntries = blocks
    .filter((b) => b.selectedLabel === "Daftar Pustaka")
    .map((b) => b.text.toLowerCase());

  const unmatchedCitations: string[] = [];
  const seenCites = new Set<string>();
  const citeRe = /\(([A-Z][A-Za-zÀ-ÖØ-öø-ÿ-]+(?:\s+(?:dkk\.|et al\.|&\s+[A-Z][A-Za-z-]+))?),\s*(\d{4}[a-z]?)\)/g;

  for (const b of blocks) {
    if (b.selectedLabel === "Paragraf Isi") {
      let m: RegExpExecArray | null;
      citeRe.lastIndex = 0;
      while ((m = citeRe.exec(b.text)) !== null) {
        const surname = m[1].split(/[\s,]/)[0].toLowerCase();
        const year = m[2].toLowerCase();
        const key = `${m[1]}, ${m[2]}`;
        if (seenCites.has(key)) continue;
        seenCites.add(key);

        const foundInBib = bibEntries.some(
          (entry) => entry.includes(surname) && entry.includes(year)
        );
        if (!foundInBib) {
          unmatchedCitations.push(key);
          items.push({
            category: "SITASI",
            severity: "warning",
            title: `Kutipan "(${key})" Belum Ada di Daftar Pustaka`,
            detail: `Paragraf #${b.index + 1} mengutip (${key}), tetapi entri penulis dan tahun tersebut tidak ditemukan di Daftar Pustaka.`,
            blockIndex: b.index,
          });
        }
      }
    }
  }

  if (unmatchedCitations.length === 0) {
    items.push({
      category: "SITASI",
      severity: "ok",
      title:
        seenCites.size > 0
          ? `Seluruh ${seenCites.size} Kutipan Cocok dengan Daftar Pustaka`
          : "Pemeriksaan Kutipan Selesai",
      detail:
        seenCites.size > 0
          ? "Semua kutipan penulis & tahun dalam paragraf sudah tercantum pada Daftar Pustaka."
          : "Tidak ditemukan kutipan format (Penulis, Tahun) yang terlewat dari Daftar Pustaka.",
    });
  }

  // 4. Overly long sentences (> 40 words)
  let longSentencesCount = 0;
  for (const b of blocks) {
    if (b.selectedLabel === "Paragraf Isi" && b.text) {
      const sents = b.text.split(/(?<=[.!?])\s+/);
      for (const s of sents) {
        const wc = s.trim().split(/\s+/).filter(Boolean).length;
        if (wc > 40) {
          longSentencesCount += 1;
          items.push({
            category: "KALIMAT_PANJANG",
            severity: "warning",
            title: `Kalimat Terlalu Panjang di Paragraf #${b.index + 1} (${wc} kata)`,
            detail: `Sebagian kalimat melebihi 40 kata: "${s.slice(0, 95)}...". Pertimbangkan memecahnya menjadi 2 kalimat agar lebih jelas dibaca.`,
            blockIndex: b.index,
          });
        }
      }
    }
  }
  if (longSentencesCount === 0) {
    items.push({
      category: "KALIMAT_PANJANG",
      severity: "ok",
      title: "Panjang Kalimat Efektif (Tidak Melebihi 40 Kata)",
      detail: "Semua kalimat pada paragraf isi memiliki panjang yang nyaman dibaca.",
    });
  }

  return {
    missingChapters,
    unmatchedCitations,
    longSentencesCount,
    captionSequenceOk,
    items,
  };
}
