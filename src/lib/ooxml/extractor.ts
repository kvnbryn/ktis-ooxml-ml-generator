import path from "node:path";
import JSZip from "jszip";
import { DOMParser } from "@xmldom/xmldom";
import type {
  AuditCheckItem,
  DocumentAuditReport,
  ExtractedBlock,
  ExtractedImage,
  ExtractionResult,
} from "./types";

const NS_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const NS_WP = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";

function twipsToCm(twips: number): number {
  return Math.round((twips / 566.929) * 100) / 100;
}

function getImageDimensionsEmu(buf: Buffer, ext: string): { widthEmu: number; heightEmu: number } {
  const defaultWidthEmu = 4320000;
  const defaultHeightEmu = 2520000;

  let widthPx = 0;
  let heightPx = 0;

  if (ext === "png" && buf.length >= 24 && buf.subarray(1, 4).toString("ascii") === "PNG") {
    widthPx = buf.readUInt32BE(16);
    heightPx = buf.readUInt32BE(20);
  } else if ((ext === "jpg" || ext === "jpeg") && buf.length > 4) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] === 0xff) {
        const marker = buf[i + 1];
        if (marker === 0xc0 || marker === 0xc2) {
          heightPx = buf.readUInt16BE(i + 5);
          widthPx = buf.readUInt16BE(i + 7);
          break;
        }
        const segLen = buf.readUInt16BE(i + 2);
        i += 2 + Math.max(segLen, 2);
      } else {
        i += 1;
      }
    }
  }

  if (widthPx > 0 && heightPx > 0) {
    const maxWidthEmu = 4680000; // 13 cm inside 14 cm text column
    const rawW = widthPx * 9525;
    const rawH = heightPx * 9525;
    if (rawW > maxWidthEmu) {
      const scale = maxWidthEmu / rawW;
      return { widthEmu: maxWidthEmu, heightEmu: Math.round(rawH * scale) };
    }
    return { widthEmu: rawW, heightEmu: rawH };
  }

  return { widthEmu: defaultWidthEmu, heightEmu: defaultHeightEmu };
}

function mostFrequent<T>(arr: T[]): T | null {
  if (arr.length === 0) return null;
  const counts = new Map<T, number>();
  for (const item of arr) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  let best = arr[0];
  let bestCnt = 0;
  for (const [k, cnt] of counts.entries()) {
    if (cnt > bestCnt) {
      best = k;
      bestCnt = cnt;
    }
  }
  return best;
}

/**
 * Traverse <w:body> elements in exact reading order (paragraphs AND tables)
 * directly from a raw .docx buffer using JSZip + @xmldom/xmldom (Potongan Kode Program 4.1).
 */
export async function extractParagraphBlocks(docxBuffer: Buffer | ArrayBuffer): Promise<ExtractionResult> {
  const zip = await JSZip.loadAsync(docxBuffer);
  const docFile = zip.file("word/document.xml");
  if (!docFile) {
    throw new Error("Berkas .docx tidak valid: word/document.xml tidak ditemukan.");
  }

  const xmlText = await docFile.async("string");
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const body = doc.getElementsByTagNameNS(NS_W, "body")[0];
  if (!body) {
    throw new Error("Berkas .docx tidak memiliki elemen <w:body>.");
  }

  // Relationships for embedded media
  const relMap = new Map<string, string>();
  const relsFile = zip.file("word/_rels/document.xml.rels");
  if (relsFile) {
    const relsXml = await relsFile.async("string");
    const relsDoc = new DOMParser().parseFromString(relsXml, "application/xml");
    const relEls = Array.from(relsDoc.getElementsByTagName("Relationship"));
    for (const rel of relEls) {
      const id = rel.getAttribute("Id") ?? "";
      const type = rel.getAttribute("Type") ?? "";
      const target = rel.getAttribute("Target") ?? "";
      if (id && target && type.includes("/image")) {
        relMap.set(id, target.replace(/^\/+/, ""));
      }
    }
  }

  const images: ExtractedImage[] = [];
  const extractedImageIds = new Set<string>();
  const blocks: ExtractedBlock[] = [];
  const allFontNames: string[] = [];
  const allFontSizes: number[] = [];
  const allLineSpacings: number[] = [];
  let totalTables = 0;

  // Flatten direct <w:p> and <w:tbl> (including inside <w:sdtContent>) in exact order
  const orderedNodes: Element[] = [];
  function collectBodyItems(parent: Element) {
    for (const ch of Array.from(parent.childNodes)) {
      if (ch.nodeType !== 1) continue;
      const el = ch as Element;
      if (el.nodeName === "w:p" || el.nodeName === "w:tbl") {
        orderedNodes.push(el);
      } else if (el.nodeName === "w:sdt") {
        const sdtContent = el.getElementsByTagNameNS(NS_W, "sdtContent")[0];
        if (sdtContent) collectBodyItems(sdtContent);
      }
    }
  }
  collectBodyItems(body);

  for (const node of orderedNodes) {
    if (node.nodeName === "w:tbl") {
      const trNodes = Array.from(node.childNodes).filter(
        (n) => n.nodeType === 1 && n.nodeName === "w:tr"
      ) as Element[];
      const rows: string[][] = [];
      let maxCols = 0;
      for (const tr of trNodes) {
        const tcNodes = Array.from(tr.childNodes).filter(
          (n) => n.nodeType === 1 && n.nodeName === "w:tc"
        ) as Element[];
        const rowCells: string[] = [];
        for (const tc of tcNodes) {
          const cellText = Array.from(tc.getElementsByTagNameNS(NS_W, "t"))
            .map((t) => t.textContent ?? "")
            .join("")
            .replace(/\s+/g, " ")
            .trim();
          rowCells.push(cellText);
        }
        if (rowCells.length > maxCols) maxCols = rowCells.length;
        if (rowCells.some((c) => c.length > 0)) rows.push(rowCells);
      }
      if (rows.length > 0) {
        totalTables += 1;
        const normalizedRows = rows.map((r) => {
          const padded = [...r];
          while (padded.length < maxCols) padded.push("");
          return padded;
        });
        blocks.push({
          index: blocks.length,
          text: "",
          styleId: "TableBlock",
          isBold: false,
          isCenter: false,
          italicWords: [],
          hasImage: false,
          imageRefIds: [],
          hasTable: true,
          tableData: { rows: normalizedRows, colCount: maxCols },
          fontNames: [],
          fontSizesPt: [],
          lineSpacings: [],
        });
      }
      continue;
    }

    // Standard <w:p> paragraph node
    const p = node;
    const runs = Array.from(p.getElementsByTagNameNS(NS_W, "r"));
    let fullText = "";
    let boldChars = 0;
    let totalChars = 0;
    const italicWords: string[] = [];
    const blockFonts: string[] = [];
    const blockSizes: number[] = [];

    for (const r of runs) {
      const tNodes = Array.from(r.getElementsByTagNameNS(NS_W, "t"));
      const runText = tNodes.map((t) => t.textContent ?? "").join("");
      if (!runText) continue;
      fullText += runText;

      const rPr = r.getElementsByTagNameNS(NS_W, "rPr")[0];
      const isRunBold = rPr ? rPr.getElementsByTagNameNS(NS_W, "b").length > 0 : false;
      const isRunItalic = rPr ? rPr.getElementsByTagNameNS(NS_W, "i").length > 0 : false;

      totalChars += runText.length;
      if (isRunBold) boldChars += runText.length;
      if (isRunItalic) {
        const words = runText.toLowerCase().match(/[a-z]+(?:-[a-z]+)?/g) ?? [];
        italicWords.push(...words);
      }

      if (rPr) {
        const rFonts = rPr.getElementsByTagNameNS(NS_W, "rFonts")[0];
        const ascii = rFonts?.getAttribute("w:ascii") || rFonts?.getAttribute("w:hAnsi");
        if (ascii) {
          blockFonts.push(ascii);
          allFontNames.push(ascii);
        }
        const szEl = rPr.getElementsByTagNameNS(NS_W, "sz")[0];
        const szVal = szEl?.getAttribute("w:val");
        if (szVal && !Number.isNaN(Number(szVal))) {
          const pt = Number(szVal) / 2;
          blockSizes.push(pt);
          allFontSizes.push(pt);
        }
      }
    }

    const pPr = Array.from(p.childNodes).find((n) => n.nodeName === "w:pPr") as Element | undefined;
    const pStyleEl = pPr?.getElementsByTagNameNS(NS_W, "pStyle")[0];
    const styleId = pStyleEl?.getAttribute("w:val") ?? "Normal";
    const jcEl = pPr?.getElementsByTagNameNS(NS_W, "jc")[0];
    const jcVal = jcEl?.getAttribute("w:val") ?? "";
    const isCenter = jcVal === "center" || styleId === "Heading1";

    const spacingEl = pPr?.getElementsByTagNameNS(NS_W, "spacing")[0];
    const lineAttr = spacingEl?.getAttribute("w:line");
    const blockLineSpacings: number[] = [];
    if (lineAttr && !Number.isNaN(Number(lineAttr))) {
      const ratio = Math.round((Number(lineAttr) / 240) * 100) / 100;
      blockLineSpacings.push(ratio);
      allLineSpacings.push(ratio);
    }

    const imageRefIds: string[] = [];
    const blips = Array.from(p.getElementsByTagNameNS(NS_A, "blip"));
    for (const blip of blips) {
      const rId = blip.getAttributeNS(NS_R, "embed") || blip.getAttribute("r:embed");
      if (rId && relMap.has(rId)) {
        imageRefIds.push(rId);
        if (!extractedImageIds.has(rId)) {
          const target = relMap.get(rId)!;
          const zipPath = target.startsWith("word/") ? target : `word/${target}`;
          const mediaFile = zip.file(zipPath);
          if (mediaFile) {
            const mediaBuf = await mediaFile.async("nodebuffer");
            const ext = path.extname(zipPath).replace(".", "").toLowerCase() || "png";
            const extentEl = p.getElementsByTagNameNS(NS_WP, "extent")[0];
            const cx = Number(extentEl?.getAttribute("cx") ?? "0");
            const cy = Number(extentEl?.getAttribute("cy") ?? "0");
            const dims =
              cx > 0 && cy > 0
                ? { widthEmu: cx, heightEmu: cy }
                : getImageDimensionsEmu(mediaBuf, ext);

            images.push({
              rId,
              target: zipPath,
              fileName: path.basename(zipPath),
              ext,
              dataBase64: mediaBuf.toString("base64"),
              widthEmu: dims.widthEmu,
              heightEmu: dims.heightEmu,
            });
            extractedImageIds.add(rId);
          }
        }
      }
    }

    const cleanedText = fullText.replace(/\s+/g, " ").trim();
    if (!cleanedText && imageRefIds.length === 0) continue;

    const isBold =
      totalChars > 0
        ? boldChars / totalChars >= 0.6
        : styleId.startsWith("Heading");

    blocks.push({
      index: blocks.length,
      text: cleanedText,
      styleId,
      isBold,
      isCenter,
      italicWords: Array.from(new Set(italicWords)),
      hasImage: imageRefIds.length > 0,
      imageRefIds,
      hasTable: false,
      fontNames: blockFonts,
      fontSizesPt: blockSizes,
      lineSpacings: blockLineSpacings,
    });
  }

  const sectPrs = Array.from(doc.getElementsByTagNameNS(NS_W, "sectPr"));
  const lastSect = sectPrs[sectPrs.length - 1];
  const pgSzEl = lastSect?.getElementsByTagNameNS(NS_W, "pgSz")[0];
  const pgMarEl = lastSect?.getElementsByTagNameNS(NS_W, "pgMar")[0];

  const pgW = Number(pgSzEl?.getAttribute("w:w") ?? "0");
  const pgH = Number(pgSzEl?.getAttribute("w:h") ?? "0");
  const marLeft = Number(pgMarEl?.getAttribute("w:left") ?? "0");
  const marTop = Number(pgMarEl?.getAttribute("w:top") ?? "0");
  const marRight = Number(pgMarEl?.getAttribute("w:right") ?? "0");
  const marBottom = Number(pgMarEl?.getAttribute("w:bottom") ?? "0");

  const marginsCmObserved = {
    left: twipsToCm(marLeft),
    top: twipsToCm(marTop),
    right: twipsToCm(marRight),
    bottom: twipsToCm(marBottom),
  };

  const isA4 = Math.abs(pgW - 11906) <= 350 && Math.abs(pgH - 16838) <= 350;
  const paperSizeObserved =
    pgW > 0 ? `${twipsToCm(pgW)} x ${twipsToCm(pgH)} cm${isA4 ? " (A4)" : ""}` : "Tidak terdeteksi";

  const isMarginOk =
    Math.abs(marginsCmObserved.left - 4.0) <= 0.25 &&
    Math.abs(marginsCmObserved.top - 3.0) <= 0.25 &&
    Math.abs(marginsCmObserved.right - 3.0) <= 0.25 &&
    Math.abs(marginsCmObserved.bottom - 3.0) <= 0.25;

  const pgNumTypes = Array.from(doc.getElementsByTagNameNS(NS_W, "pgNumType"));
  const hasLowerRoman = pgNumTypes.some((n) => n.getAttribute("w:fmt") === "lowerRoman");
  const hasArabicRestart = sectPrs.length >= 2 && hasLowerRoman;

  const primaryFontObserved = mostFrequent(allFontNames) ?? "Default / Tidak Seragam";
  const primarySizePtObserved = mostFrequent(allFontSizes);
  const primaryLineSpacingObserved = mostFrequent(allLineSpacings);

  const isFontOk =
    primaryFontObserved.toLowerCase().includes("times new roman") && primarySizePtObserved === 12;
  const isSpacingOk =
    primaryLineSpacingObserved !== null && Math.abs(primaryLineSpacingObserved - 1.5) <= 0.1;

  const styledHeadingsCount = blocks.filter((b) => /^Heading[123]$/i.test(b.styleId)).length;
  const hasProperStyles = styledHeadingsCount >= 2;

  const checks: AuditCheckItem[] = [
    {
      parameter: "Ukuran Kertas A4",
      expected: "21,0 x 29,7 cm (A4)",
      observed: paperSizeObserved,
      passed: isA4,
    },
    {
      parameter: "Margin Halaman KTIS",
      expected: "Kiri 4 cm; Atas/Kanan/Bawah 3 cm",
      observed: `Kiri ${marginsCmObserved.left} cm, Atas ${marginsCmObserved.top} cm, Kanan ${marginsCmObserved.right} cm, Bawah ${marginsCmObserved.bottom} cm`,
      passed: isMarginOk,
    },
    {
      parameter: "Huruf & Ukuran Isi",
      expected: "Times New Roman 12 pt",
      observed: `${primaryFontObserved}${primarySizePtObserved ? ` ${primarySizePtObserved} pt` : ""}`,
      passed: isFontOk,
    },
    {
      parameter: "Spasi Baris Paragraf",
      expected: "1,5 baris",
      observed: primaryLineSpacingObserved ? `${primaryLineSpacingObserved} baris` : "Belum diatur (1,0/auto)",
      passed: isSpacingOk,
    },
    {
      parameter: "Pemisahan Halaman Romawi & Arab",
      expected: "Halaman awal Romawi, Bab I mulai 1",
      observed: hasArabicRestart ? "Sudah terpisah" : "Belum dipisahkan",
      passed: hasArabicRestart,
    },
    {
      parameter: "Gaya Judul Bab & Sub-bab",
      expected: "Memakai Style Heading resmi",
      observed: `${styledHeadingsCount} judul ber-style ditemukan`,
      passed: hasProperStyles,
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const complianceScore = Math.round((passedCount / checks.length) * 100);

  const audit: DocumentAuditReport = {
    complianceScore,
    paperSizeObserved,
    marginsCmObserved,
    hasRomanArabicSplit: hasArabicRestart,
    primaryFontObserved,
    primarySizePtObserved,
    primaryLineSpacingObserved,
    totalBlocks: blocks.length,
    totalImages: images.length,
    totalTables,
    checks,
  };

  return { blocks, images, audit };
}
