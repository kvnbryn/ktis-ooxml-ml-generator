"use client";

import { useEffect, useState } from "react";

interface EvaluationReport {
  structure_classification: {
    model_type: string;
    total_rows: number;
    train_rows: number;
    test_rows: number;
    train_seconds: number;
    labels: string[];
    metrics: {
      accuracy: number;
      precision_weighted: number;
      recall_weighted: number;
      f1_weighted: number;
    };
    per_class: Record<
      string,
      { precision: number; recall: number; f1_score: number; support: number }
    >;
    confusion_matrix: number[][];
  };
  spell_correction: {
    module_name: string;
    unseen_typo_samples: number;
    unseen_typo_top1_correct: number;
    benchmark_rule_cases: number;
    benchmark_rule_passed: number;
    confusion_counts: { TP: number; TN: number; FP: number; FN: number };
    metrics: {
      accuracy: number;
      precision: number;
      recall: number;
      f1_score: number;
    };
  };
}

interface PendingFeedbackRow {
  id: string;
  text: string;
  predictedLabel: string;
  correctedLabel: string;
  createdAt: string;
}

interface TrainingRunRow {
  id: string;
  feedbackUsedCount: number;
  totalDatasetRows: number;
  accuracyBefore: number | null;
  accuracyAfter: number;
  precisionAfter: number;
  recallAfter: number;
  f1After: number;
  spellAccuracyAfter: number;
  trainSeconds: number;
  createdAt: string;
}

const CHART_ITEMS = [
  {
    file: "chart1_dataset_distribution.png",
    title: "Distribusi Dataset 6 Kelas (Data Latih 80% vs Data Uji 20%)",
  },
  {
    file: "chart2_confusion_matrix_svm.png",
    title: "Heatmap Confusion Matrix Klasifikasi Struktur TF-IDF + SVM",
  },
  {
    file: "chart3_metrics_comparison.png",
    title: "Perbandingan Precision, Recall, dan F1-Score Per Kelas",
  },
  {
    file: "chart4_spell_correction_eval.png",
    title: "Rekapitulasi Evaluasi Kinerja Kedua Modul Lokal (Acuan Tabel 4.2)",
  },
];

export function MlEvaluationView({ isAdmin = false }: { isAdmin?: boolean }) {
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [totalFeedbackCount, setTotalFeedbackCount] = useState(0);
  const [pendingFeedback, setPendingFeedback] = useState<PendingFeedbackRow[]>([]);
  const [trainingRuns, setTrainingRuns] = useState<TrainingRunRow[]>([]);
  const [retraining, setRetraining] = useState(false);
  const [retrainMsg, setRetrainMsg] = useState<string | null>(null);
  const [chartVersion, setChartVersion] = useState<number>(1);
  const [sampleText, setSampleText] = useState("");
  const [sampleLabel, setSampleLabel] = useState("Sub-bab");

  async function loadAll() {
    try {
      const [evRes, rtRes] = await Promise.all([
        fetch("/api/admin/evaluation", { cache: "no-store" }),
        fetch("/api/admin/retrain", { cache: "no-store" }),
      ]);
      if (!evRes.ok) throw new Error("Gagal memuat laporan evaluasi ML.");
      setReport(await evRes.json());
      if (rtRes.ok) {
        const rt = await rtRes.json();
        setPendingCount(Number(rt.pendingCount ?? 0));
        setTotalFeedbackCount(Number(rt.totalFeedbackCount ?? 0));
        setPendingFeedback(rt.pendingFeedback ?? []);
        setTrainingRuns(rt.trainingRuns ?? []);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleRetrain(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setRetraining(true);
    setRetrainMsg(null);
    setError(null);
    try {
      const bodyPayload =
        sampleText.trim().length >= 3
          ? { manualSample: { text: sampleText.trim(), label: sampleLabel, isBold: false, isCenter: false } }
          : {};
      const res = await fetch("/api/admin/retrain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyPayload),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Gagal melatih ulang model.");
        return;
      }
      setSampleText("");
      setChartVersion(Date.now());
      const beforePct =
        typeof d.run?.accuracyBefore === "number"
          ? `${(d.run.accuracyBefore * 100).toFixed(2)}% → `
          : "";
      const afterPct = `${(Number(d.run?.accuracyAfter ?? 0) * 100).toFixed(2)}%`;
      setRetrainMsg(
        `Model berhasil dilatih ulang (${d.usedCount} data koreksi baru · total ${d.run?.totalDatasetRows} baris · Akurasi ${beforePct}${afterPct} dalam ${d.run?.trainSeconds}s).`
      );
      await loadAll();
    } catch {
      setError("Gagal terhubung ke layanan Python ML lokal (port 8001).");
    } finally {
      setRetraining(false);
    }
  }

  if (error) {
    return (
      <div className="rounded border border-crimson/30 bg-crimson-soft p-4 text-sm text-crimson">
        {error}
      </div>
    );
  }

  if (!report) {
    return (
      <div className="rounded border border-hairline bg-sheet p-8 text-center text-sm text-muted">
        Memuat metrik evaluasi model Machine Learning lokal...
      </div>
    );
  }

  const svm = report.structure_classification;
  const spell = report.spell_correction;

  return (
    <div className="space-y-6">
      {/* Tabel 4.2 Summary Table */}
      <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-2 border-b border-hairline pb-4 sm:flex-row sm:items-end">
          <div>
            <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-cobalt">
              Bukti Evaluasi Eksperimen · Acuan Tabel 4.2 Laporan KTIS
            </div>
            <h2 className="mt-1 font-serif text-xl font-semibold text-ink">
              Ringkasan Kinerja Model Klasifikasi &amp; Koreksi Ejaan Lokal
            </h2>
          </div>
          <div className="font-mono text-xs text-muted tabular-nums">
            Total Dataset: {svm.total_rows} blok (Train {svm.train_rows} / Test {svm.test_rows} · {svm.train_seconds}s)
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-hairline bg-paper font-mono text-xs uppercase text-muted">
                <th className="px-4 py-2.5">Modul Pengujian Lokal</th>
                <th className="px-4 py-2.5 text-right">Accuracy</th>
                <th className="px-4 py-2.5 text-right">Precision</th>
                <th className="px-4 py-2.5 text-right">Recall</th>
                <th className="px-4 py-2.5 text-right">F1-Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline font-mono text-xs tabular-nums">
              <tr>
                <td className="px-4 py-3 font-sans text-sm font-medium text-ink">
                  1. Klasifikasi Struktur Dokumen (TF-IDF + Fitur XML + SVM)
                </td>
                <td className="px-4 py-3 text-right font-semibold text-cobalt">
                  {(svm.metrics.accuracy * 100).toFixed(2)}%
                </td>
                <td className="px-4 py-3 text-right">
                  {(svm.metrics.precision_weighted * 100).toFixed(2)}%
                </td>
                <td className="px-4 py-3 text-right">
                  {(svm.metrics.recall_weighted * 100).toFixed(2)}%
                </td>
                <td className="px-4 py-3 text-right font-semibold text-teal">
                  {(svm.metrics.f1_weighted * 100).toFixed(2)}%
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-sans text-sm font-medium text-ink">
                  2. Koreksi Ejaan (Damerau-Levenshtein + Bigram N-Gram + Morfosintaksis)
                </td>
                <td className="px-4 py-3 text-right font-semibold text-cobalt">
                  {(spell.metrics.accuracy * 100).toFixed(2)}%
                </td>
                <td className="px-4 py-3 text-right">
                  {(spell.metrics.precision * 100).toFixed(2)}%
                </td>
                <td className="px-4 py-3 text-right">
                  {(spell.metrics.recall * 100).toFixed(2)}%
                </td>
                <td className="px-4 py-3 text-right font-semibold text-teal">
                  {(spell.metrics.f1_score * 100).toFixed(2)}%
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Interactive Confusion Matrix & Per-Class Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm lg:col-span-7">
          <h3 className="font-serif text-lg font-semibold text-ink">
            Matriks Konfusi 6 Kelas (Data Uji Unseen, n = {svm.test_rows})
          </h3>
          <p className="mt-1 text-xs text-muted">
            Baris menunjukkan kelas asli (<span className="italic">Ground Truth</span>), kolom menunjukkan prediksi model SVM.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-center font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-hairline bg-paper text-[11px] text-muted">
                  <th className="px-2 py-2 text-left">Asli \ Prediksi</th>
                  {svm.labels.map((l) => (
                    <th key={l} className="px-2 py-2 font-medium">
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {svm.confusion_matrix.map((row, ri) => (
                  <tr key={svm.labels[ri]}>
                    <td className="px-2 py-2 text-left font-sans text-xs font-semibold text-ink">
                      {svm.labels[ri]}
                    </td>
                    {row.map((val, ci) => {
                      const isDiag = ri === ci;
                      return (
                        <td
                          key={ci}
                          className={`px-2 py-2 ${
                            isDiag
                              ? "bg-cobalt-soft font-bold text-cobalt"
                              : val > 0
                              ? "bg-crimson-soft font-semibold text-crimson"
                              : "text-muted/60"
                          }`}
                        >
                          {val}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm lg:col-span-5">
          <h3 className="font-serif text-lg font-semibold text-ink">Kinerja Per-Kelas SVM</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-hairline bg-paper text-[11px] text-muted">
                  <th className="px-2 py-2 font-sans">Kelas</th>
                  <th className="px-2 py-2 text-right">Prec</th>
                  <th className="px-2 py-2 text-right">Rec</th>
                  <th className="px-2 py-2 text-right">F1</th>
                  <th className="px-2 py-2 text-right">N</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {svm.labels.map((lbl) => {
                  const m = svm.per_class[lbl];
                  return (
                    <tr key={lbl}>
                      <td className="px-2 py-2 font-sans font-medium text-ink">{lbl}</td>
                      <td className="px-2 py-2 text-right">{(m.precision * 100).toFixed(1)}%</td>
                      <td className="px-2 py-2 text-right">{(m.recall * 100).toFixed(1)}%</td>
                      <td className="px-2 py-2 text-right font-semibold text-cobalt">
                        {(m.f1_score * 100).toFixed(1)}%
                      </td>
                      <td className="px-2 py-2 text-right text-muted">{m.support}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 rounded border border-hairline bg-paper p-3 text-xs text-muted">
            <strong>Koreksi Ejaan:</strong> TP={spell.confusion_counts.TP}, TN={spell.confusion_counts.TN},
            FP={spell.confusion_counts.FP}, FN={spell.confusion_counts.FN} ({spell.unseen_typo_top1_correct}/
            {spell.unseen_typo_samples} typo acak + {spell.benchmark_rule_passed}/{spell.benchmark_rule_cases}{" "}
            kasus KBBI/morfosintaksis/asing).
          </div>
        </div>
      </div>

      {/* Human-in-the-Loop Continuous Learning Panel */}
      <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-4 md:flex-row md:items-center">
          <div>
            <h3 className="font-serif text-lg font-semibold text-ink">
              Pembelajaran Model Berkelanjutan (Human-in-the-Loop)
            </h3>
            <p className="mt-1 text-xs text-muted">
              Koreksi susunan bagian oleh mahasiswa otomatis terekam menjadi data latih baru.{" "}
              <span className="font-semibold text-ink">
                {pendingCount} koreksi menunggu dilatih
              </span>{" "}
              (total {totalFeedbackCount} koreksi terekam).
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleRetrain()}
              disabled={retraining}
              className="shrink-0 rounded bg-cobalt px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-cobalt-dark disabled:opacity-60"
            >
              {retraining ? "Sedang Melatih Ulang Model..." : "Latih Ulang Model Sekarang"}
            </button>
          )}
        </div>

        {retrainMsg && (
          <div className="mt-4 rounded border border-teal/30 bg-teal-soft px-4 py-2.5 text-xs font-medium text-teal">
            {retrainMsg}
          </div>
        )}

        {isAdmin && (
          <form onSubmit={handleRetrain} className="mt-4 grid gap-2 sm:grid-cols-12">
            <input
              type="text"
              value={sampleText}
              onChange={(e) => setSampleText(e.target.value)}
              placeholder="Opsional: tambah contoh kalimat/judul baru untuk langsung ikut dilatih..."
              className="rounded border border-hairline bg-paper/50 px-3 py-1.5 text-xs outline-none focus:border-cobalt focus:bg-sheet sm:col-span-7"
            />
            <select
              value={sampleLabel}
              onChange={(e) => setSampleLabel(e.target.value)}
              className="rounded border border-hairline bg-paper/50 px-3 py-1.5 text-xs outline-none focus:border-cobalt sm:col-span-3"
            >
              {svm.labels.map((lbl) => (
                <option key={lbl} value={lbl}>
                  {lbl}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={retraining}
              className="rounded border border-cobalt/40 bg-cobalt-soft px-3 py-1.5 text-xs font-semibold text-cobalt hover:bg-cobalt hover:text-white disabled:opacity-50 sm:col-span-2"
            >
              Tambah &amp; Latih
            </button>
          </form>
        )}

        {isAdmin && pendingFeedback.length > 0 && (
          <div className="mt-4">
            <div className="text-xs font-semibold text-ink">Antrean Koreksi Pengguna ({pendingFeedback.length})</div>
            <div className="mt-2 max-h-40 divide-y divide-hairline overflow-y-auto rounded border border-hairline bg-paper/40 px-3">
              {pendingFeedback.map((fb) => (
                <div key={fb.id} className="flex flex-col justify-between gap-1 py-2 text-xs sm:flex-row sm:items-center">
                  <span className="truncate text-ink">{fb.text}</span>
                  <span className="shrink-0 font-mono text-[11px] text-cobalt">
                    {fb.predictedLabel} → {fb.correctedLabel}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {trainingRuns.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <div className="mb-2 text-xs font-semibold text-ink">Riwayat Pelatihan Ulang Model</div>
            <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-hairline bg-paper text-[11px] text-muted">
                  <th className="px-3 py-2 font-sans">Waktu</th>
                  <th className="px-3 py-2 text-right font-sans">Data Baru</th>
                  <th className="px-3 py-2 text-right font-sans">Total Dataset</th>
                  <th className="px-3 py-2 text-right font-sans">Akurasi SVM</th>
                  <th className="px-3 py-2 text-right font-sans">F1-Score</th>
                  <th className="px-3 py-2 text-right font-sans">Waktu Latih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {trainingRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="px-3 py-2 font-sans text-muted">
                      {new Date(run.createdAt).toLocaleString("id-ID")}
                    </td>
                    <td className="px-3 py-2 text-right">+{run.feedbackUsedCount}</td>
                    <td className="px-3 py-2 text-right">{run.totalDatasetRows}</td>
                    <td className="px-3 py-2 text-right font-semibold text-cobalt">
                      {run.accuracyBefore !== null
                        ? `${(run.accuracyBefore * 100).toFixed(2)}% → `
                        : ""}
                      {(run.accuracyAfter * 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 text-right text-teal">
                      {(run.f1After * 100).toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 text-right text-muted">{run.trainSeconds}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4 High-Res Proof Charts */}
      <div className="grid gap-6 md:grid-cols-2">
        {CHART_ITEMS.map((item) => (
          <div key={item.file} className="rounded-md border border-hairline bg-sheet p-4 shadow-sm">
            <div className="mb-2 text-xs font-semibold text-ink">{item.title}</div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/admin/charts/${item.file}?v=${chartVersion}`}
              alt={item.title}
              className="w-full rounded border border-hairline bg-white"
            />
          </div>
        ))}
      </div>
    </div>
  );
}
