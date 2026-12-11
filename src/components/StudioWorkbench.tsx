"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  AcademicAuditReport,
  CorrectionSuggestion,
  CorrectionType,
  DocumentAuditReport,
  KtisClassLabel,
  LayoutValidationResult,
  ReviewedBlock,
  ThesisMetadata,
} from "@/lib/ooxml/types";

const CLASS_OPTIONS: Array<{ value: KtisClassLabel; label: string }> = [
  { value: "Judul Bab", label: "Judul Bab" },
  { value: "Sub-bab", label: "Sub-bab" },
  { value: "Sub-sub-bab", label: "Sub-sub-bab" },
  { value: "Paragraf Isi", label: "Isi Paragraf" },
  { value: "Caption", label: "Judul Gambar / Tabel" },
  { value: "Daftar Pustaka", label: "Daftar Pustaka" },
];

const SIMPLE_TYPE_LABEL: Record<CorrectionType, { label: string; badgeClass: string; inlineClass: string }> = {
  TYPO: {
    label: "Salah Ketik",
    badgeClass: "bg-crimson-soft text-crimson border-crimson/30",
    inlineClass: "border-b-2 border-crimson bg-crimson-soft/75 text-crimson",
  },
  REAL_WORD_ERROR: {
    label: "Kurang Tepat di Kalimat",
    badgeClass: "bg-crimson-soft text-crimson border-crimson/30",
    inlineClass: "border-b-2 border-dashed border-crimson bg-crimson-soft/75 text-crimson",
  },
  TIDAK_BAKU: {
    label: "Kata Tidak Baku",
    badgeClass: "bg-amber-soft text-amber border-amber/30",
    inlineClass: "border-b-2 border-amber bg-amber-soft/85 text-amber",
  },
  MORFOSINTAKSIS: {
    label: "Penulisan 'di'",
    badgeClass: "bg-amber-soft text-amber border-amber/30",
    inlineClass: "border-b-2 border-amber bg-amber-soft/85 text-amber",
  },
  ISTILAH_ASING: {
    label: "Kata Asing (Miring)",
    badgeClass: "bg-cobalt-soft text-cobalt border-cobalt/30",
    inlineClass: "border-b border-dashed border-cobalt bg-cobalt-soft/80 italic text-cobalt",
  },
};

interface JobSummary {
  id: string;
  originalFileName: string;
  generatedFileName: string | null;
  status: string;
  initialCompliance: number | null;
  finalCompliance: number | null;
  blockCount: number;
  correctionCount: number;
  createdAt: string;
}

const EMPTY_METADATA: ThesisMetadata = {
  judul: "",
  bentuk: "Prototipe",
  namaMahasiswa: "",
  nim: "",
  programStudi: "S1 Teknik Informatika",
  jurusan: "Teknik Elektro",
  pembimbing1: "Ir. Yaulie D.Y. Rindengan, S.T., M.Sc., M.M.",
  nipPembimbing1: "197501282002121002",
  pembimbing2: "",
  nipPembimbing2: "",
  abstrakId: "",
  kataKunciId: "",
  abstrakEn: "",
  kataKunciEn: "",
  tahun: String(new Date().getFullYear()),
};

function matchesCorrectionFilter(c: CorrectionSuggestion, f: "ALL" | "TYPO" | "KBBI" | "ASING") {
  if (f === "ALL") return true;
  if (f === "TYPO") return c.type === "TYPO" || c.type === "REAL_WORD_ERROR";
  if (f === "KBBI") return c.type === "TIDAK_BAKU" || c.type === "MORFOSINTAKSIS";
  return c.type === "ISTILAH_ASING";
}

function renderPreviewText(block: ReviewedBlock, corrs: CorrectionSuggestion[]): React.ReactNode {
  const accepted = corrs
    .filter((c) => c.blockIndex === block.index && c.accepted)
    .sort((a, b) => a.start - b.start);

  if (accepted.length === 0) return block.text;

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  for (const c of accepted) {
    if (c.start < cursor || c.end > block.text.length) continue;
    if (c.start > cursor) nodes.push(<span key={`p-${cursor}`}>{block.text.slice(cursor, c.start)}</span>);
    if (c.type === "ISTILAH_ASING") {
      nodes.push(
        <em key={c.id} className="italic">
          {block.text.slice(c.start, c.end)}
        </em>
      );
    } else {
      nodes.push(<span key={c.id}>{c.suggestion}</span>);
    }
    cursor = c.end;
  }
  if (cursor < block.text.length) nodes.push(<span key={`t-${cursor}`}>{block.text.slice(cursor)}</span>);
  return nodes;
}

export function StudioWorkbench() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [reviewTab, setReviewTab] = useState<"words" | "completeness" | "preview">("words");
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [activeTemplateName, setActiveTemplateName] = useState("Template Resmi KTIS FT UNSRAT (A4)");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [currentFileName, setCurrentFileName] = useState("");
  const [audit, setAudit] = useState<DocumentAuditReport | null>(null);
  const [academicAudit, setAcademicAudit] = useState<AcademicAuditReport | null>(null);
  const [metadata, setMetadata] = useState<ThesisMetadata>(EMPTY_METADATA);
  const [showCoverForm, setShowCoverForm] = useState(false);
  const [blocks, setBlocks] = useState<ReviewedBlock[]>([]);
  const [corrections, setCorrections] = useState<CorrectionSuggestion[]>([]);
  const [focusedBlock, setFocusedBlock] = useState<number | null>(null);
  const [typeFilter, setTypeFilter] = useState<"ALL" | "TYPO" | "KBBI" | "ASING">("ALL");
  const [openExplainBlock, setOpenExplainBlock] = useState<number | null>(null);
  const [openContextId, setOpenContextId] = useState<string | null>(null);

  const [layoutChecks, setLayoutChecks] = useState<LayoutValidationResult[]>([]);
  const [feedbackCapturedCount, setFeedbackCapturedCount] = useState(0);
  const [generationStats, setGenerationStats] = useState<{
    injectedBlocksCount: number;
    injectedImagesCount: number;
    injectedTablesCount: number;
    textFixesApplied: number;
    italicTagsApplied: number;
  } | null>(null);

  async function refreshJobsAndHealth() {
    try {
      const [jobsRes, healthRes] = await Promise.all([
        fetch("/api/documents", { cache: "no-store" }),
        fetch("/api/health", { cache: "no-store" }),
      ]);
      if (jobsRes.ok) {
        const d = await jobsRes.json();
        setJobs(d.jobs ?? []);
      }
      if (healthRes.ok) {
        const h = await healthRes.json();
        if (h.activeTemplate?.name) setActiveTemplateName(h.activeTemplate.name);
      }
    } catch {
      // ignore initial poll failure
    }
  }

  useEffect(() => {
    refreshJobsAndHealth();
  }, []);

  async function handleAnalyzeUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) return;
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      const res = await fetch("/api/documents", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membaca file Word.");
        setUploading(false);
        return;
      }
      setCurrentJobId(data.job.id);
      setCurrentFileName(data.job.originalFileName);
      setAudit(data.audit);
      setAcademicAudit(data.academicAudit ?? null);
      if (data.metadata) setMetadata(data.metadata);
      setBlocks(data.blocks);
      setCorrections(data.corrections);
      setFocusedBlock(null);
      setTypeFilter("ALL");
      setReviewTab("words");
      setStep(2);
      refreshJobsAndHealth();
    } catch {
      setError("Gagal terhubung ke layanan pemeriksa lokal. Pastikan server Python ML aktif.");
    } finally {
      setUploading(false);
    }
  }

  async function openExistingJob(jobId: string) {
    setError(null);
    try {
      const res = await fetch(`/api/documents/${jobId}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membuka dokumen.");
        return;
      }
      setCurrentJobId(data.job.id);
      setCurrentFileName(data.job.originalFileName);
      setAudit(data.audit);
      setAcademicAudit(data.academicAudit ?? null);
      if (data.metadata) setMetadata(data.metadata);
      setBlocks(data.blocks);
      setCorrections(data.corrections);
      setFocusedBlock(null);
      setReviewTab("words");
      if (data.layoutChecks) setLayoutChecks(data.layoutChecks);
      setStep(data.job.status === "GENERATED" ? 3 : 2);
    } catch {
      setError("Gagal memuat data dokumen.");
    }
  }

  async function handleDeleteJob(jobId: string) {
    await fetch(`/api/documents/${jobId}`, { method: "DELETE" });
    refreshJobsAndHealth();
  }

  function updateBlockLabel(blockIndex: number, newLabel: KtisClassLabel) {
    setBlocks((prev) =>
      prev.map((b) => (b.index === blockIndex ? { ...b, selectedLabel: newLabel } : b))
    );
  }

  function toggleCorrection(id: string) {
    setCorrections((prev) =>
      prev.map((c) => (c.id === id ? { ...c, accepted: !c.accepted } : c))
    );
  }

  function chooseCandidate(id: string, word: string) {
    setCorrections((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const cased =
          c.original[0] && c.original[0] === c.original[0].toUpperCase()
            ? word[0].toUpperCase() + word.slice(1)
            : word;
        return { ...c, suggestion: cased, accepted: true };
      })
    );
  }

  function setAllCorrections(accept: boolean) {
    setCorrections((prev) =>
      prev.map((c) => (matchesCorrectionFilter(c, typeFilter) ? { ...c, accepted: accept } : c))
    );
  }

  async function handleGenerateDocx() {
    if (!currentJobId) return;
    setError(null);
    setGenerating(true);
    try {
      const res = await fetch(`/api/documents/${currentJobId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blocks, corrections, metadata }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membuat dokumen Word.");
        setGenerating(false);
        return;
      }
      setLayoutChecks(data.layoutChecks ?? []);
      setAcademicAudit(data.academicAudit ?? academicAudit);
      setFeedbackCapturedCount(Number(data.feedbackCapturedCount ?? 0));
      setGenerationStats(data.stats ?? null);
      setStep(3);
      refreshJobsAndHealth();
    } catch {
      setError("Gagal menghubungi server saat menyusun dokumen.");
    } finally {
      setGenerating(false);
    }
  }

  const correctionsByBlock = useMemo(() => {
    const map = new Map<number, CorrectionSuggestion[]>();
    for (const c of corrections) {
      const list = map.get(c.blockIndex) ?? [];
      list.push(c);
      map.set(c.blockIndex, list);
    }
    return map;
  }, [corrections]);

  const filteredCorrections = useMemo(() => {
    return corrections.filter((c) => {
      if (focusedBlock !== null && c.blockIndex !== focusedBlock) return false;
      return matchesCorrectionFilter(c, typeFilter);
    });
  }, [corrections, focusedBlock, typeFilter]);

  const summaryCounts = useMemo(() => {
    const accepted = corrections.filter((c) => c.accepted);
    const warningsCount = academicAudit?.items.filter((i) => i.severity === "warning").length ?? 0;
    return {
      textFixes: accepted.filter((c) => c.type !== "ISTILAH_ASING").length,
      italics: accepted.filter((c) => c.type === "ISTILAH_ASING").length,
      tables: blocks.filter((b) => b.hasTable).length,
      images: blocks.filter((b) => b.hasImage).length,
      warningsCount,
    };
  }, [corrections, academicAudit, blocks]);

  function renderHighlightedText(block: ReviewedBlock) {
    const blockCorrs = (correctionsByBlock.get(block.index) ?? [])
      .filter((c) => c.accepted)
      .sort((a, b) => a.start - b.start);

    if (blockCorrs.length === 0) return <span>{block.text}</span>;

    const parts: React.ReactNode[] = [];
    let cursor = 0;
    for (const c of blockCorrs) {
      if (c.start < cursor || c.end > block.text.length) continue;
      if (c.start > cursor) parts.push(<span key={`t-${cursor}`}>{block.text.slice(cursor, c.start)}</span>);
      const style = SIMPLE_TYPE_LABEL[c.type];
      parts.push(
        <button
          key={c.id}
          type="button"
          onClick={() => {
            setFocusedBlock(block.index);
            setTypeFilter("ALL");
          }}
          className={`mx-0.5 rounded-sm px-1 py-0.5 text-left ${style.inlineClass}`}
        >
          {block.text.slice(c.start, c.end)}
        </button>
      );
      cursor = c.end;
    }
    if (cursor < block.text.length) parts.push(<span key={`tail-${cursor}`}>{block.text.slice(cursor)}</span>);
    return <>{parts}</>;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      {/* Clean Page Title + Plain 3-Step Switcher */}
      <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-ink sm:text-3xl">
            Periksa &amp; Rapikan Naskah Skripsi
          </h1>
          <p className="mt-1 text-sm text-muted">
            Menggunakan acuan <span className="text-ink">{activeTemplateName}</span>
          </p>
        </div>

        <div className="flex items-center gap-4 text-sm">
          {[
            { num: 1, label: "1. Pilih File" },
            { num: 2, label: "2. Periksa Isi & Ejaan" },
            { num: 3, label: "3. Unduh Hasil" },
          ].map((s) => {
            const active = step === s.num;
            const clickable =
              s.num === 1 || (s.num === 2 && blocks.length > 0) || (s.num === 3 && layoutChecks.length > 0);
            return (
              <button
                key={s.num}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && setStep(s.num as 1 | 2 | 3)}
                className={`border-b-2 pb-1.5 font-medium transition-colors ${
                  active
                    ? "border-cobalt text-cobalt"
                    : clickable
                    ? "border-transparent text-muted hover:text-ink"
                    : "cursor-not-allowed border-transparent text-muted/45"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-center justify-between rounded border border-crimson/30 bg-crimson-soft px-4 py-3 text-sm text-crimson">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-xs underline">
            Tutup
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 1: CHOOSE FILE & RECENT DOCUMENTS                              */}
      {/* =================================================================== */}
      {step === 1 && (
        <div className="mt-7 grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <form
              onSubmit={handleAnalyzeUpload}
              className="rounded-md border border-hairline bg-sheet p-6 shadow-sm sm:p-7"
            >
              <div className="mx-auto max-w-sm py-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/manuscript-editorial.png"
                  alt="Ilustrasi unggah naskah mentah"
                  className="h-auto w-full object-contain"
                />
              </div>

              <h2 className="mt-4 font-serif text-xl font-semibold text-ink">
                Masukkan File Word Naskah Anda
              </h2>
              <p className="mt-1 text-sm text-muted">
                Tidak masalah jika font, ukuran kertas, atau daftar bab di file masih belum rapi. Sistem
                akan memeriksanya terlebih dahulu sebelum diubah.
              </p>

              <label className="mt-5 block cursor-pointer rounded border border-dashed border-cobalt/40 bg-paper/50 px-5 py-6 text-center transition-colors hover:border-cobalt hover:bg-cobalt-soft/40">
                <div className="text-sm font-semibold text-cobalt">
                  {selectedFile ? selectedFile.name : "Klik di sini untuk memilih file (.docx)"}
                </div>
                <div className="mt-1 text-xs text-muted">
                  {selectedFile
                    ? `Ukuran: ${(selectedFile.size / 1024).toFixed(1)} KB`
                    : "Format Microsoft Word (.docx) · Maksimal 25 MB"}
                </div>
                <input
                  type="file"
                  accept=".docx"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                />
              </label>

              <button
                type="submit"
                disabled={!selectedFile || uploading}
                className="mt-5 w-full rounded bg-cobalt px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cobalt-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? "Sedang membaca isi dokumen..." : "Mulai Periksa Naskah"}
              </button>
            </form>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm sm:p-7">
              <div className="flex items-center justify-between border-b border-hairline pb-3">
                <h2 className="font-serif text-xl font-semibold text-ink">Dokumen Sebelumnya</h2>
                <button
                  type="button"
                  onClick={refreshJobsAndHealth}
                  className="text-xs font-medium text-cobalt hover:underline"
                >
                  Muat ulang
                </button>
              </div>

              {jobs.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted">
                  Belum ada file yang diperiksa. Pilih file <code className="font-mono">.docx</code> di
                  sebelah kiri untuk memulai.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-hairline">
                  {jobs.map((job) => (
                    <div
                      key={job.id}
                      className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-ink">
                          {job.originalFileName}
                        </div>
                        <div className="mt-0.5 text-xs text-muted">
                          {job.blockCount} bagian · {job.correctionCount} saran ejaan ·{" "}
                          {job.status === "GENERATED" ? "Sudah dirapikan" : "Menunggu persetujuan"}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openExistingJob(job.id)}
                          className="rounded border border-hairline bg-paper px-3 py-1 text-xs font-medium text-ink hover:border-cobalt"
                        >
                          Buka
                        </button>
                        {job.status === "GENERATED" && (
                          <a
                            href={`/api/documents/${job.id}/download`}
                            className="rounded bg-cobalt px-3 py-1 text-xs font-medium text-white hover:bg-cobalt-dark"
                          >
                            Unduh
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteJob(job.id)}
                          className="px-2 py-1 text-xs text-muted hover:text-crimson"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 2: CALM BEGINNER-FRIENDLY REVIEW + COVER FORM + PREVIEW        */}
      {/* =================================================================== */}
      {step === 2 && audit && (
        <div className="mt-6 space-y-5">
          {/* Calm Plain-Indonesian Summary Strip */}
          <div className="rounded-md border border-hairline bg-sheet p-5 shadow-sm">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="text-xs font-medium text-muted">Berkas sedang diperiksa: {currentFileName}</div>
                <div className="mt-1 text-base font-semibold text-ink">
                  Terbaca {blocks.length} bagian naskah, {summaryCounts.images} gambar, dan{" "}
                  {summaryCounts.tables} tabel.
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Format asal menggunakan huruf {audit.primaryFontObserved}
                  {audit.primarySizePtObserved ? ` ${audit.primarySizePtObserved} pt` : ""} (margin kiri{" "}
                  {audit.marginsCmObserved.left} cm). Seluruh tata letak akan disesuaikan otomatis ke standar A4 kampus.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowCoverForm((v) => !v)}
                className="shrink-0 rounded border border-cobalt/40 bg-cobalt-soft px-4 py-2 text-xs font-semibold text-cobalt transition-colors hover:bg-cobalt hover:text-white"
              >
                {showCoverForm ? "Tutup Form Sampul & Abstrak" : "Isi Sampul, Pengesahan & Abstrak"}
              </button>
            </div>

            {/* Optional Frontmatter Identity Form */}
            {showCoverForm && (
              <div className="mt-5 border-t border-hairline pt-5">
                <div className="mb-3 text-xs text-muted">
                  Isi kolom di bawah jika ingin sekalian melengkapi <strong>Cover Depan, Lembar Pengesahan, Abstrak, dan Kata Pengantar</strong> pada file Word hasil unduhan. Kolom yang dikosongkan akan dibiarkan bersih agar mudah diisi manual nanti.
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="sm:col-span-2 lg:col-span-2">
                    <label className="block text-xs font-medium text-muted">Judul Skripsi</label>
                    <input
                      type="text"
                      value={metadata.judul}
                      onChange={(e) => setMetadata({ ...metadata, judul: e.target.value })}
                      placeholder="Contoh: Rancang Bangun Aplikasi Web..."
                      className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted">Bentuk Tugas Akhir</label>
                    <select
                      value={metadata.bentuk}
                      onChange={(e) => setMetadata({ ...metadata, bentuk: e.target.value })}
                      className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                    >
                      <option value="Prototipe">Prototipe</option>
                      <option value="Skripsi">Skripsi</option>
                      <option value="Karya Tulis Ilmiah">Karya Tulis Ilmiah</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted">Nama Mahasiswa</label>
                    <input
                      type="text"
                      value={metadata.namaMahasiswa}
                      onChange={(e) => setMetadata({ ...metadata, namaMahasiswa: e.target.value })}
                      className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted">NIM</label>
                    <input
                      type="text"
                      value={metadata.nim}
                      onChange={(e) => setMetadata({ ...metadata, nim: e.target.value })}
                      className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted">Tahun</label>
                    <input
                      type="text"
                      value={metadata.tahun}
                      onChange={(e) => setMetadata({ ...metadata, tahun: e.target.value })}
                      className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                  <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2 lg:col-span-3">
                    <div>
                      <label className="block text-xs font-medium text-muted">Pembimbing I</label>
                      <input
                        type="text"
                        value={metadata.pembimbing1}
                        onChange={(e) => setMetadata({ ...metadata, pembimbing1: e.target.value })}
                        className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-muted">NIP Pembimbing I</label>
                      <input
                        type="text"
                        value={metadata.nipPembimbing1}
                        onChange={(e) => setMetadata({ ...metadata, nipPembimbing1: e.target.value })}
                        className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-muted">Pembimbing II (Opsional)</label>
                      <input
                        type="text"
                        value={metadata.pembimbing2}
                        onChange={(e) => setMetadata({ ...metadata, pembimbing2: e.target.value })}
                        placeholder="Kosongkan jika belum ada"
                        className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-muted">NIP Pembimbing II (Opsional)</label>
                      <input
                        type="text"
                        value={metadata.nipPembimbing2}
                        onChange={(e) => setMetadata({ ...metadata, nipPembimbing2: e.target.value })}
                        placeholder="Kosongkan jika belum ada"
                        className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-xs font-medium text-muted">Abstrak Bahasa Indonesia (Opsional)</label>
                    <textarea
                      rows={2}
                      value={metadata.abstrakId}
                      onChange={(e) => setMetadata({ ...metadata, abstrakId: e.target.value })}
                      placeholder="Ringkasan masalah, metode, dan hasil utama..."
                      className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted">Kata Kunci (ID)</label>
                    <input
                      type="text"
                      value={metadata.kataKunciId}
                      onChange={(e) => setMetadata({ ...metadata, kataKunciId: e.target.value })}
                      placeholder="Karya Tulis Ilmiah, Koreksi Ejaan, OOXML"
                      className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-muted">Abstract Bahasa Inggris (Opsional)</label>
                    <input
                      type="text"
                      value={metadata.abstrakEn}
                      onChange={(e) => setMetadata({ ...metadata, abstrakEn: e.target.value })}
                      placeholder="English version of your abstract..."
                      className="mt-1 w-full rounded border border-hairline bg-paper/40 px-3 py-1.5 text-sm outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3 Clean Review Sub-Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-hairline pb-2">
            <button
              type="button"
              onClick={() => setReviewTab("words")}
              className={`rounded px-3.5 py-1.5 text-sm font-medium transition-colors ${
                reviewTab === "words" ? "bg-cobalt text-white" : "text-muted hover:text-ink"
              }`}
            >
              Periksa Susunan &amp; Kata ({corrections.length})
            </button>
            <button
              type="button"
              onClick={() => setReviewTab("completeness")}
              className={`rounded px-3.5 py-1.5 text-sm font-medium transition-colors ${
                reviewTab === "completeness" ? "bg-cobalt text-white" : "text-muted hover:text-ink"
              }`}
            >
              Kelengkapan Bab &amp; Sitasi{" "}
              {summaryCounts.warningsCount > 0 ? `(${summaryCounts.warningsCount} catatan)` : ""}
            </button>
            <button
              type="button"
              onClick={() => setReviewTab("preview")}
              className={`rounded px-3.5 py-1.5 text-sm font-medium transition-colors ${
                reviewTab === "preview" ? "bg-cobalt text-white" : "text-muted hover:text-ink"
              }`}
            >
              Pratinjau Kertas A4
            </button>
          </div>

          {/* SUB-TAB 1: WORDS & STRUCTURE */}
          {reviewTab === "words" && (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left: Clean Manuscript Flow */}
              <div className="rounded-md border border-hairline bg-sheet shadow-sm lg:col-span-7">
                <div className="flex items-center justify-between border-b border-hairline px-5 py-3">
                  <span className="text-sm font-semibold text-ink">Isi Naskah &amp; Jenis Bagian</span>
                  {focusedBlock !== null && (
                    <button
                      type="button"
                      onClick={() => setFocusedBlock(null)}
                      className="text-xs font-medium text-cobalt hover:underline"
                    >
                      Lihat semua bagian
                    </button>
                  )}
                </div>

                <div className="max-h-[580px] divide-y divide-hairline overflow-y-auto">
                  {blocks.map((block) => {
                    const isFocused = focusedBlock === block.index;
                    const explainOpen = openExplainBlock === block.index;

                    return (
                      <div
                        key={block.index}
                        className={`p-4 ${isFocused ? "bg-cobalt-soft/35" : "hover:bg-paper/40"}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted">Bagian {block.index + 1}</span>
                            {block.hasTable ? (
                              <span className="rounded bg-teal-soft px-2 py-0.5 text-xs font-medium text-teal">
                                Tabel Data
                              </span>
                            ) : (
                              <select
                                value={block.selectedLabel}
                                onChange={(e) =>
                                  updateBlockLabel(block.index, e.target.value as KtisClassLabel)
                                }
                                className="rounded border border-hairline bg-paper px-2 py-0.5 text-xs font-medium text-ink outline-none focus:border-cobalt"
                              >
                                {CLASS_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )}
                            {block.hasImage && (
                              <span className="text-xs font-medium text-teal">· Ada Gambar</span>
                            )}
                          </div>

                          {!block.hasTable && block.classProbs && block.classProbs.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setOpenExplainBlock(explainOpen ? null : block.index)}
                              className="text-[11px] text-muted hover:text-cobalt hover:underline"
                            >
                              {explainOpen ? "Tutup rincian AI" : "Rincian AI"}
                            </button>
                          )}
                        </div>

                        {/* Progressive Disclosure: Explainable ML details only when clicked */}
                        {explainOpen && block.classProbs && (
                          <div className="mt-2 rounded border border-hairline bg-paper p-2.5 text-[11px] text-muted">
                            <div className="font-semibold text-ink">
                              Alasan Prediksi AI (SVM + Ciri XML):
                            </div>
                            <div className="mt-1 flex flex-wrap gap-2">
                              {block.classProbs.map((cp) => (
                                <span key={cp.label} className="font-mono text-ink">
                                  {cp.label}: {(cp.prob * 100).toFixed(1)}%
                                </span>
                              ))}
                            </div>
                            {block.xmlFeatures && (
                              <div className="mt-1 font-mono">
                                Jumlah kata: {block.xmlFeatures.wordCount} · Rasio huruf kapital:{" "}
                                {(block.xmlFeatures.capsRatio * 100).toFixed(0)}% · Bold asal:{" "}
                                {block.xmlFeatures.isBold ? "Ya" : "Tidak"}
                              </div>
                            )}
                          </div>
                        )}

                        {block.hasTable && block.tableData ? (
                          <div className="mt-2 overflow-x-auto rounded border border-hairline">
                            <table className="w-full border-collapse text-left text-xs">
                              <tbody>
                                {block.tableData.rows.slice(0, 5).map((row, ri) => (
                                  <tr key={ri} className={ri === 0 ? "bg-paper font-semibold" : "border-t border-hairline"}>
                                    {row.map((cell, ci) => (
                                      <td key={ci} className="border-r border-hairline px-2 py-1 last:border-r-0">
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : block.text ? (
                          <p
                            className={`mt-2 leading-relaxed text-ink ${
                              block.selectedLabel === "Judul Bab"
                                ? "font-serif text-base font-bold"
                                : block.selectedLabel === "Sub-bab" || block.selectedLabel === "Sub-sub-bab"
                                ? "text-sm font-semibold"
                                : "text-sm"
                            }`}
                          >
                            {renderHighlightedText(block)}
                          </p>
                        ) : (
                          <p className="mt-2 text-xs italic text-muted">
                            [Gambar dari dokumen asal akan dipindahkan utuh]
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Beginner-Friendly Suggestion List */}
              <div className="rounded-md border border-hairline bg-sheet shadow-sm lg:col-span-5">
                <div className="border-b border-hairline px-5 py-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-ink">Saran Perbaikan Kata</span>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setAllCorrections(true)}
                        className="font-medium text-teal hover:underline"
                      >
                        Pakai semua
                      </button>
                      <span className="text-hairline">|</span>
                      <button
                        type="button"
                        onClick={() => setAllCorrections(false)}
                        className="text-muted hover:text-crimson hover:underline"
                      >
                        Abaikan semua
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
                    {(
                      [
                        ["ALL", "Semua"],
                        ["TYPO", "Salah Ketik"],
                        ["KBBI", "Kata Baku & 'di'"],
                        ["ASING", "Kata Asing"],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTypeFilter(val)}
                        className={`rounded px-2.5 py-1 font-medium ${
                          typeFilter === val ? "bg-cobalt text-white" : "bg-paper text-muted hover:text-ink"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-[540px] divide-y divide-hairline overflow-y-auto p-3">
                  {filteredCorrections.length === 0 ? (
                    <div className="py-10 text-center text-xs text-muted">
                      Tidak ada saran perbaikan pada kategori ini.
                    </div>
                  ) : (
                    filteredCorrections.map((c) => {
                      const info = SIMPLE_TYPE_LABEL[c.type];
                      const showCtx = openContextId === c.id;
                      return (
                        <div
                          key={c.id}
                          className={`p-3 ${c.accepted ? "" : "opacity-60"}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span
                                className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold ${info.badgeClass}`}
                              >
                                {info.label}
                              </span>
                              <div className="mt-1.5 text-sm">
                                {c.type === "ISTILAH_ASING" ? (
                                  <span>
                                    <span className="font-medium">{c.original}</span> →{" "}
                                    <em className="font-serif italic text-cobalt">{c.original}</em>
                                  </span>
                                ) : (
                                  <span>
                                    <span className="line-through text-crimson">{c.original}</span> →{" "}
                                    <span className="font-semibold text-teal">{c.suggestion}</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleCorrection(c.id)}
                              className={`shrink-0 rounded border px-2.5 py-1 text-xs font-medium ${
                                c.accepted
                                  ? "border-teal/40 bg-teal-soft text-teal"
                                  : "border-hairline bg-paper text-muted"
                              }`}
                            >
                              {c.accepted ? "Perbaiki" : "Biarkan"}
                            </button>
                          </div>

                          <p className="mt-1 text-xs text-muted">
                            Bagian {c.blockIndex + 1} · {c.reason}
                          </p>

                          {c.candidates.length > 0 && (
                            <div className="mt-1.5">
                              {c.type === "TYPO" && c.candidates.length > 1 && (
                                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                                  <span className="text-muted">Pilihan lain:</span>
                                  {c.candidates.slice(0, 3).map((cand) => (
                                    <button
                                      key={cand.word}
                                      type="button"
                                      onClick={() => chooseCandidate(c.id, cand.word)}
                                      className="rounded border border-hairline bg-paper px-1.5 py-0.5 hover:border-cobalt"
                                    >
                                      {cand.word}
                                    </button>
                                  ))}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => setOpenContextId(showCtx ? null : c.id)}
                                className="mt-1 text-[11px] text-muted hover:text-cobalt hover:underline"
                              >
                                {showCtx ? "Sembunyikan skor kata" : "Lihat skor konteks AI"}
                              </button>
                              {showCtx && (
                                <div className="mt-1 rounded bg-paper p-2 font-mono text-[10px] text-muted">
                                  {c.candidates.slice(0, 3).map((cand) => (
                                    <div key={cand.word}>
                                      {cand.word} · jarak sunting={cand.distance} · peluang konteks=
                                      {cand.bigramProb}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SUB-TAB 2: ACADEMIC COMPLETENESS & CITATIONS */}
          {reviewTab === "completeness" && academicAudit && (
            <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm">
              <h2 className="font-serif text-xl font-semibold text-ink">
                Pemeriksaan Kelengkapan Skripsi, Sitasi &amp; Kalimat
              </h2>
              <p className="mt-1 text-sm text-muted">
                Membantu memastikan tidak ada bab yang terlewat, kutipan yang lupa ditulis di Daftar
                Pustaka, atau kalimat yang terlalu panjang.
              </p>

              <div className="mt-5 space-y-3">
                {academicAudit.items.map((item, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col justify-between gap-2 rounded border p-4 sm:flex-row sm:items-center ${
                      item.severity === "ok"
                        ? "border-teal/30 bg-teal-soft/50"
                        : "border-amber/30 bg-amber-soft/60"
                    }`}
                  >
                    <div>
                      <div
                        className={`text-sm font-semibold ${
                          item.severity === "ok" ? "text-teal" : "text-amber"
                        }`}
                      >
                        {item.title}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">{item.detail}</p>
                    </div>
                    {item.blockIndex !== undefined && (
                      <button
                        type="button"
                        onClick={() => {
                          setFocusedBlock(item.blockIndex!);
                          setReviewTab("words");
                        }}
                        className="shrink-0 rounded border border-hairline bg-sheet px-3 py-1 text-xs font-medium text-ink hover:border-cobalt"
                      >
                        Lihat di Naskah
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SUB-TAB 3: LIVE A4 PAPER PREVIEW */}
          {reviewTab === "preview" && (
            <div className="rounded-md border border-hairline bg-paper/70 p-4 sm:p-8">
              <div className="mx-auto max-w-[760px] rounded border border-hairline bg-white px-10 py-12 shadow-sm font-serif text-ink">
                {metadata.judul.trim() && (
                  <div className="mb-10 border-b border-hairline pb-8 text-center">
                    <div className="text-base font-bold uppercase tracking-wide">
                      {metadata.judul}
                    </div>
                    <div className="mt-4 text-sm font-semibold uppercase">{metadata.bentuk}</div>
                    <div className="mt-4 text-xs text-muted">
                      Oleh {metadata.namaMahasiswa} ({metadata.nim}) · {metadata.tahun}
                    </div>
                  </div>
                )}

                <div className="space-y-3 text-[15px] leading-[1.75]">
                  {blocks.map((block) => {
                    if (block.hasTable && block.tableData) {
                      return (
                        <div key={block.index} className="my-4 overflow-x-auto">
                          <table className="w-full border-collapse border border-slate-400 font-sans text-xs">
                            <tbody>
                              {block.tableData.rows.map((r, ri) => (
                                <tr key={ri} className={ri === 0 ? "bg-slate-200 font-bold" : ""}>
                                  {r.map((cell, ci) => (
                                    <td
                                      key={ci}
                                      className={`border border-slate-400 px-2.5 py-1.5 ${
                                        ri === 0 ? "text-center" : ""
                                      }`}
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    }
                    if (!block.text.trim()) {
                      return block.hasImage ? (
                        <div
                          key={block.index}
                          className="my-3 rounded border border-dashed border-hairline bg-paper/40 py-4 text-center font-sans text-xs text-muted"
                        >
                          [Gambar terpusat di dokumen hasil Word]
                        </div>
                      ) : null;
                    }
                    if (block.selectedLabel === "Judul Bab") {
                      return (
                        <div
                          key={block.index}
                          className="pt-6 pb-2 text-center text-base font-bold uppercase"
                        >
                          {block.text}
                        </div>
                      );
                    }
                    if (block.selectedLabel === "Sub-bab") {
                      return (
                        <div key={block.index} className="pt-3 text-[15px] font-bold">
                          {renderPreviewText(block, corrections)}
                        </div>
                      );
                    }
                    if (block.selectedLabel === "Sub-sub-bab") {
                      return (
                        <div key={block.index} className="pt-2 text-[15px] font-bold">
                          {renderPreviewText(block, corrections)}
                        </div>
                      );
                    }
                    if (block.selectedLabel === "Caption") {
                      return (
                        <div key={block.index} className="py-1 text-center text-sm">
                          {renderPreviewText(block, corrections)}
                        </div>
                      );
                    }
                    if (block.selectedLabel === "Daftar Pustaka") {
                      return (
                        <p key={block.index} className="pl-8 -indent-8 text-sm">
                          {block.text}
                        </p>
                      );
                    }
                    return (
                      <p key={block.index} className="text-justify indent-10">
                        {renderPreviewText(block, corrections)}
                      </p>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Calm Bottom Action Bar */}
          <div className="sticky bottom-3 z-20 flex flex-col justify-between gap-3 rounded-md border border-cobalt/25 bg-sheet px-5 py-3.5 shadow-md sm:flex-row sm:items-center">
            <div className="text-xs text-muted">
              Akan diterapkan:{" "}
              <strong className="text-ink">{summaryCounts.textFixes} perbaikan kata</strong>,{" "}
              <strong className="text-ink">{summaryCounts.italics} cetak miring asing</strong>, serta{" "}
              <strong className="text-ink">{summaryCounts.tables} tabel</strong> ke template resmi.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded border border-hairline bg-paper px-3.5 py-2 text-xs font-medium text-ink"
              >
                Ganti File
              </button>
              <button
                type="button"
                onClick={handleGenerateDocx}
                disabled={generating}
                className="rounded bg-cobalt px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-cobalt-dark disabled:opacity-60"
              >
                {generating ? "Menyusun File Word..." : "Buat & Unduh File Rapi (.docx)"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* STEP 3: DOWNLOAD READY DOCUMENT                                     */}
      {/* =================================================================== */}
      {step === 3 && (
        <div className="mt-7 space-y-6">
          <div className="rounded-md border border-teal/30 bg-sheet p-6 shadow-sm sm:p-8">
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-teal">
                  Dokumen Selesai Disusun
                </div>
                <h2 className="mt-1 font-serif text-2xl font-semibold text-ink">
                  File Word Standar KTIS Siap Diunduh
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Naskah <strong className="text-ink">{currentFileName}</strong> telah disusun ke dalam{" "}
                  {activeTemplateName}.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="rounded border border-hairline bg-paper px-4 py-2.5 text-sm font-medium text-ink"
                >
                  Periksa Lagi
                </button>
                {currentJobId && (
                  <a
                    href={`/api/documents/${currentJobId}/download`}
                    className="rounded bg-cobalt px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cobalt-dark"
                  >
                    Unduh File Word (.docx)
                  </a>
                )}
              </div>
            </div>

            {generationStats && (
              <div className="mt-6 grid grid-cols-2 gap-4 border-t border-hairline pt-4 text-sm sm:grid-cols-4">
                <div>
                  <div className="font-semibold text-ink">{generationStats.injectedBlocksCount}</div>
                  <div className="text-xs text-muted">Bagian &amp; Paragraf</div>
                </div>
                <div>
                  <div className="font-semibold text-ink">
                    {generationStats.injectedImagesCount} gambar · {generationStats.injectedTablesCount} tabel
                  </div>
                  <div className="text-xs text-muted">Media &amp; Tabel</div>
                </div>
                <div>
                  <div className="font-semibold text-teal">{generationStats.textFixesApplied}</div>
                  <div className="text-xs text-muted">Perbaikan Kata</div>
                </div>
                <div>
                  <div className="font-semibold text-cobalt">{generationStats.italicTagsApplied}</div>
                  <div className="text-xs text-muted">Kata Asing Dicetak Miring</div>
                </div>
              </div>
            )}

            {feedbackCapturedCount > 0 && (
              <p className="mt-4 border-t border-hairline pt-3 text-xs text-cobalt">
                {feedbackCapturedCount} koreksi susunan bagian Anda disimpan untuk melatih ulang model AI.
              </p>
            )}
          </div>

          <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm">
            <h3 className="font-serif text-lg font-semibold text-ink">
              Daftar Pengecekan Format Akhir (Acuan Tabel 4.3)
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-hairline bg-paper text-xs font-semibold text-muted">
                    <th className="px-4 py-2.5">Aturan KTIS</th>
                    <th className="px-4 py-2.5">Standar Kampus</th>
                    <th className="px-4 py-2.5">Hasil di File Word</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {layoutChecks.map((row) => (
                    <tr key={row.parameter}>
                      <td className="px-4 py-3 font-medium text-ink">{row.parameter}</td>
                      <td className="px-4 py-3 text-muted">{row.standard}</td>
                      <td className="px-4 py-3 text-xs text-muted">{row.detail}</td>
                      <td className="px-4 py-3 text-right">
                        <span className="rounded bg-teal-soft px-2.5 py-0.5 text-xs font-semibold text-teal">
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
