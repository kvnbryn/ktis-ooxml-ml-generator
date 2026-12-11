"use client";

import { useEffect, useState } from "react";
import { MlEvaluationView } from "./MlEvaluationView";

interface MasterTemplateRow {
  id: string;
  name: string;
  fileName: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
}

type DictType = "KBBI_BAKU" | "TIDAK_BAKU" | "ISTILAH_ASING";

interface DictWordRow {
  id: string;
  word: string;
  replacement: string | null;
  type: DictType;
  source: string;
}

export function AdminConsole() {
  const [tab, setTab] = useState<"templates" | "dictionary" | "evaluation">("templates");
  const [templates, setTemplates] = useState<MasterTemplateRow[]>([]);
  const [tplFile, setTplFile] = useState<File | null>(null);
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplLoading, setTplLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [dictType, setDictType] = useState<DictType>("TIDAK_BAKU");
  const [searchQ, setSearchQ] = useState("");
  const [words, setWords] = useState<DictWordRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [newWord, setNewWord] = useState("");
  const [newRepl, setNewRepl] = useState("");

  async function loadTemplates() {
    const res = await fetch("/api/admin/templates", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setTemplates(d.templates ?? []);
    }
  }

  async function loadDictionary(type = dictType, q = searchQ) {
    const params = new URLSearchParams();
    params.set("type", type);
    if (q.trim()) params.set("q", q.trim());
    const res = await fetch(`/api/admin/dictionary?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const d = await res.json();
      setWords(d.words ?? []);
      const cMap: Record<string, number> = {};
      for (const row of d.counts ?? []) {
        cMap[row.type] = row._count._all;
      }
      setCounts(cMap);
    }
  }

  useEffect(() => {
    loadTemplates();
    loadDictionary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleUploadTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!tplFile) return;
    setTplLoading(true);
    setMsg(null);
    const fd = new FormData();
    fd.append("file", tplFile);
    fd.append("name", tplName);
    fd.append("description", tplDesc);
    fd.append("setActive", "true");
    const res = await fetch("/api/admin/templates", { method: "POST", body: fd });
    const d = await res.json();
    setTplLoading(false);
    if (!res.ok) {
      setMsg(d.error || "Gagal mengunggah template.");
      return;
    }
    setTplFile(null);
    setTplName("");
    setTplDesc("");
    setMsg("Template baru berhasil disimpan dan langsung aktif.");
    loadTemplates();
  }

  async function handleActivateTemplate(id: string) {
    await fetch("/api/admin/templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    loadTemplates();
  }

  async function handleDeleteTemplate(id: string) {
    const res = await fetch(`/api/admin/templates?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const d = await res.json();
      setMsg(d.error || "Gagal menghapus template.");
      return;
    }
    loadTemplates();
  }

  async function handleAddWord(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/admin/dictionary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        word: newWord,
        replacement: dictType === "TIDAK_BAKU" ? newRepl : null,
        type: dictType,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Gagal menambah kata.");
      return;
    }
    setNewWord("");
    setNewRepl("");
    setMsg("Kosakata baru tersimpan dan aktif di pemeriksa ejaan.");
    loadDictionary(dictType, searchQ);
  }

  async function handleDeleteWord(id: string) {
    await fetch(`/api/admin/dictionary?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    loadDictionary(dictType, searchQ);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-ink sm:text-3xl">
            Pengelolaan Template, Kamus &amp; Hasil Pengujian Model
          </h1>
          <p className="mt-1 text-sm text-muted">
            Khusus Admin Program Studi untuk mengatur acuan format resmi dan memeriksa kinerja model AI.
          </p>
        </div>

        <div className="flex flex-wrap gap-4 text-sm">
          {(
            [
              ["templates", "Template Kampus"],
              ["dictionary", "Daftar Kosakata"],
              ["evaluation", "Bukti Pengujian ML"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`border-b-2 pb-1.5 font-medium transition-colors ${
                tab === key
                  ? "border-cobalt text-cobalt"
                  : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {msg && (
        <div className="mt-4 rounded border border-cobalt/30 bg-cobalt-soft px-4 py-2.5 text-xs font-medium text-cobalt">
          {msg}
        </div>
      )}

      {tab === "templates" && (
        <div className="mt-7 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <form
              onSubmit={handleUploadTemplate}
              className="rounded-md border border-hairline bg-sheet p-6 shadow-sm"
            >
              <h2 className="font-serif text-lg font-semibold text-ink">
                Unggah Template Baru (.docx)
              </h2>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-muted">Nama Template</label>
                  <input
                    type="text"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="Contoh: Template KTIS 2026"
                    className="mt-1 w-full rounded border border-hairline bg-paper/50 px-3 py-2 text-sm outline-none focus:border-cobalt"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted">Keterangan</label>
                  <input
                    type="text"
                    value={tplDesc}
                    onChange={(e) => setTplDesc(e.target.value)}
                    placeholder="Acuan resmi Fakultas Teknik UNSRAT"
                    className="mt-1 w-full rounded border border-hairline bg-paper/50 px-3 py-2 text-sm outline-none focus:border-cobalt"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted">File Template (.docx)</label>
                  <input
                    type="file"
                    accept=".docx"
                    required
                    onChange={(e) => setTplFile(e.target.files?.[0] ?? null)}
                    className="mt-1 w-full text-xs text-muted"
                  />
                </div>
                <button
                  type="submit"
                  disabled={tplLoading || !tplFile}
                  className="w-full rounded bg-cobalt px-4 py-2 text-sm font-semibold text-white hover:bg-cobalt-dark disabled:opacity-50"
                >
                  {tplLoading ? "Menyimpan..." : "Simpan & Aktifkan"}
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm">
              <h2 className="font-serif text-lg font-semibold text-ink">Template Tersedia</h2>
              <div className="mt-4 divide-y divide-hairline">
                {templates.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{t.name}</span>
                        {t.isActive && (
                          <span className="rounded bg-teal-soft px-2 py-0.5 text-[11px] font-semibold text-teal">
                            Sedang Dipakai
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-muted">{t.fileName}</div>
                    </div>

                    {!t.isActive && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleActivateTemplate(t.id)}
                          className="rounded border border-cobalt/40 bg-cobalt-soft px-3 py-1 text-xs font-medium text-cobalt"
                        >
                          Pakai Template Ini
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(t.id)}
                          className="px-2 py-1 text-xs text-muted hover:text-crimson"
                        >
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "dictionary" && (
        <div className="mt-7 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <form
              onSubmit={handleAddWord}
              className="rounded-md border border-hairline bg-sheet p-6 shadow-sm"
            >
              <h2 className="font-serif text-lg font-semibold text-ink">Tambah Kata Kamus</h2>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-muted">Jenis Kamus</label>
                  <select
                    value={dictType}
                    onChange={(e) => {
                      const v = e.target.value as DictType;
                      setDictType(v);
                      loadDictionary(v, searchQ);
                    }}
                    className="mt-1 w-full rounded border border-hairline bg-paper px-3 py-2 text-sm"
                  >
                    <option value="TIDAK_BAKU">Kata Tidak Baku → Baku ({counts.TIDAK_BAKU ?? 0})</option>
                    <option value="ISTILAH_ASING">Kata Asing Wajib Miring ({counts.ISTILAH_ASING ?? 0})</option>
                    <option value="KBBI_BAKU">Kata Baku KBBI ({counts.KBBI_BAKU ?? 0})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted">
                    {dictType === "TIDAK_BAKU" ? "Kata Salah / Tidak Baku" : "Kata"}
                  </label>
                  <input
                    type="text"
                    required
                    value={newWord}
                    onChange={(e) => setNewWord(e.target.value)}
                    className="mt-1 w-full rounded border border-hairline bg-paper/50 px-3 py-2 text-sm outline-none focus:border-cobalt"
                  />
                </div>
                {dictType === "TIDAK_BAKU" && (
                  <div>
                    <label className="block text-xs font-medium text-muted">Kata Bakunya</label>
                    <input
                      type="text"
                      required
                      value={newRepl}
                      onChange={(e) => setNewRepl(e.target.value)}
                      className="mt-1 w-full rounded border border-hairline bg-paper/50 px-3 py-2 text-sm outline-none focus:border-cobalt"
                    />
                  </div>
                )}
                <button
                  type="submit"
                  className="w-full rounded bg-cobalt px-4 py-2 text-sm font-semibold text-white hover:bg-cobalt-dark"
                >
                  Simpan Kata
                </button>
              </div>
            </form>
          </div>

          <div className="lg:col-span-8">
            <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm">
              <div className="flex flex-col justify-between gap-3 border-b border-hairline pb-4 sm:flex-row sm:items-center">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["TIDAK_BAKU", "Tidak Baku"],
                      ["ISTILAH_ASING", "Kata Asing"],
                      ["KBBI_BAKU", "Kata Baku KBBI"],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setDictType(val);
                        loadDictionary(val, searchQ);
                      }}
                      className={`rounded px-3 py-1 text-xs font-medium ${
                        dictType === val ? "bg-cobalt text-white" : "bg-paper text-muted"
                      }`}
                    >
                      {lbl} ({counts[val] ?? 0})
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => {
                    setSearchQ(e.target.value);
                    loadDictionary(dictType, e.target.value);
                  }}
                  placeholder="Cari kata..."
                  className="rounded border border-hairline bg-paper px-3 py-1.5 text-xs outline-none focus:border-cobalt"
                />
              </div>

              <div className="mt-3 max-h-[460px] divide-y divide-hairline overflow-y-auto">
                {words.map((w) => (
                  <div key={w.id} className="flex items-center justify-between py-2 text-sm">
                    <div>
                      <span className="font-medium text-ink">{w.word}</span>
                      {w.replacement && (
                        <span className="ml-2 text-teal">→ {w.replacement}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteWord(w.id)}
                      className="text-xs text-muted hover:text-crimson"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "evaluation" && (
        <div className="mt-7">
          <MlEvaluationView isAdmin={true} />
        </div>
      )}
    </div>
  );
}
