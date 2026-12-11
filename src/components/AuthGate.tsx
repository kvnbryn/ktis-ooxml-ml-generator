"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function AuthGate() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [nimOrNip, setNimOrNip] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login" ? { email, password } : { name, nimOrNip, email, password };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Email atau kata sandi kurang tepat.");
        setLoading(false);
        return;
      }
      router.push(data.user.role === "ADMIN" ? "/admin" : "/studio");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
      setLoading(false);
    }
  }

  function fillDemo(type: "mahasiswa" | "admin") {
    setMode("login");
    setError(null);
    if (type === "mahasiswa") {
      setEmail("kevin.kalengkongan@unsrat.ac.id");
      setPassword("KevinKTIS2026!");
    } else {
      setEmail("admin@unsrat.ac.id");
      setPassword("AdminKTIS2026!");
    }
  }

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-hairline bg-sheet">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/brand-emblem.png"
              alt="Logo Tata Tulis KTIS"
              className="h-9 w-9 object-contain"
            />
            <div>
              <div className="font-serif text-lg font-semibold leading-none text-ink">
                Asisten Tata Tulis KTIS
              </div>
              <div className="mt-1 text-xs text-muted">
                Program Studi S1 Teknik Informatika · Universitas Sam Ratulangi
              </div>
            </div>
          </div>
          <span className="hidden text-xs text-muted sm:inline">
            Berjalan 100% Lokal di Perangkat Kampus
          </span>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-10 lg:grid-cols-12 lg:py-16">
        {/* Left: Calm Editorial Overview & Bespoke Illustration */}
        <div className="lg:col-span-7">
          <h1 className="font-serif text-3xl font-semibold leading-snug tracking-tight text-ink sm:text-4xl">
            Rapikan Format Skripsi &amp; Periksa Ejaan Tanpa Mengatur Ulang Manual
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted">
            Cukup unggah naskah Word (<code className="font-mono text-sm text-ink">.docx</code>) yang masih
            berantakan. Sistem membantu mengenali susunan bab, memeriksa salah ketik serta kata tidak baku
            KBBI, menandai kata asing cetak miring, lalu menyusunnya kembali ke{" "}
            <span className="italic">template</span> resmi Fakultas Teknik UNSRAT.
          </p>

          <div className="mt-7 max-w-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/manuscript-editorial.png"
              alt="Ilustrasi penataan naskah skripsi menjadi dokumen KTIS rapi"
              className="h-auto w-full object-contain"
            />
          </div>

          <div className="mt-6 grid max-w-xl gap-3 border-t border-hairline pt-5 text-sm text-muted sm:grid-cols-3">
            <div>
              <span className="block font-semibold text-ink">1. Unggah Naskah</span>
              <span className="text-xs">Teks, gambar, dan tabel ikut terbaca utuh.</span>
            </div>
            <div>
              <span className="block font-semibold text-ink">2. Periksa &amp; Setujui</span>
              <span className="text-xs">Cek saran kata, sitasi, dan isi sampul depan.</span>
            </div>
            <div>
              <span className="block font-semibold text-ink">3. Unduh Siap Cetak</span>
              <span className="text-xs">Sudah A4, margin 4-3-3-3 cm, Romawi &amp; Arab.</span>
            </div>
          </div>
        </div>

        {/* Right: Clean Archival Paper Sign-in Card */}
        <div className="lg:col-span-5">
          <div className="rounded-md border border-hairline bg-sheet p-6 shadow-sm sm:p-8">
            <div className="flex border-b border-hairline pb-3">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`flex-1 pb-2 text-center text-sm font-semibold transition-colors ${
                  mode === "login"
                    ? "border-b-2 border-cobalt text-cobalt"
                    : "text-muted hover:text-ink"
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`flex-1 pb-2 text-center text-sm font-semibold transition-colors ${
                  mode === "register"
                    ? "border-b-2 border-cobalt text-cobalt"
                    : "text-muted hover:text-ink"
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === "register" && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-muted">Nama Lengkap</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Nama sesuai KTM"
                      className="mt-1.5 w-full rounded border border-hairline bg-paper/40 px-3 py-2 text-sm text-ink outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted">NIM</label>
                    <input
                      type="text"
                      required
                      value={nimOrNip}
                      onChange={(e) => setNimOrNip(e.target.value)}
                      placeholder="220211060166"
                      className="mt-1.5 w-full rounded border border-hairline bg-paper/40 px-3 py-2 text-sm text-ink outline-none focus:border-cobalt focus:bg-sheet"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-muted">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@unsrat.ac.id"
                  className="mt-1.5 w-full rounded border border-hairline bg-paper/40 px-3 py-2 text-sm text-ink outline-none focus:border-cobalt focus:bg-sheet"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-muted">Kata Sandi</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="mt-1.5 w-full rounded border border-hairline bg-paper/40 px-3 py-2 text-sm text-ink outline-none focus:border-cobalt focus:bg-sheet"
                />
              </div>

              {error && (
                <div className="rounded border border-crimson/30 bg-crimson-soft px-3 py-2 text-xs text-crimson">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded bg-cobalt px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-cobalt-dark disabled:opacity-60"
              >
                {loading
                  ? "Sedang memproses..."
                  : mode === "login"
                  ? "Masuk"
                  : "Buat Akun Mahasiswa"}
              </button>
            </form>

            <div className="mt-6 border-t border-hairline pt-4">
              <div className="text-xs text-muted">Akun contoh untuk langsung mencoba:</div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo("mahasiswa")}
                  className="rounded border border-hairline bg-paper/70 px-3 py-2 text-left text-xs transition-colors hover:border-cobalt/50 hover:bg-cobalt-soft"
                >
                  <div className="font-semibold text-ink">Mahasiswa</div>
                  <div className="text-[11px] text-muted">Isi otomatis</div>
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("admin")}
                  className="rounded border border-hairline bg-paper/70 px-3 py-2 text-left text-xs transition-colors hover:border-cobalt/50 hover:bg-cobalt-soft"
                >
                  <div className="font-semibold text-ink">Admin Prodi</div>
                  <div className="text-[11px] text-muted">Isi otomatis</div>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
