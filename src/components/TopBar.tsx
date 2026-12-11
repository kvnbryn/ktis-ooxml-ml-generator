"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export interface NavUser {
  id: string;
  name: string;
  nimOrNip: string;
  email: string;
  role: "MAHASISWA" | "ADMIN";
}

export function TopBar({ user }: { user: NavUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mlOffline, setMlOffline] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (active) setMlOffline(!d.mlOnline);
      })
      .catch(() => {
        if (active) setMlOffline(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/me", { method: "DELETE" });
    router.push("/");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-sheet/95 backdrop-blur">
      {mlOffline && (
        <div className="border-b border-crimson/20 bg-crimson-soft px-4 py-1.5 text-center text-xs font-medium text-crimson">
          Layanan pemeriksa kata &amp; susunan bab lokal (port 8001) sedang tidak aktif. Nyalakan terlebih dahulu sebelum mengunggah naskah.
        </div>
      )}
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/studio" className="flex items-center gap-2.5">
            {/* Bespoke architectural emblem rendered seamlessly on paper */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/brand-emblem.png"
              alt="Logo Tata Tulis KTIS"
              className="h-9 w-9 object-contain"
            />
            <div>
              <div className="font-serif text-lg font-semibold leading-none tracking-tight text-ink">
                Asisten Tata Tulis KTIS
              </div>
              <div className="mt-0.5 text-[11px] text-muted">
                Fakultas Teknik · Universitas Sam Ratulangi
              </div>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 border-l border-hairline pl-5 sm:flex">
            <Link
              href="/studio"
              className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                pathname.startsWith("/studio")
                  ? "bg-cobalt-soft text-cobalt"
                  : "text-muted hover:text-ink"
              }`}
            >
              Periksa Naskah
            </Link>
            {user.role === "ADMIN" ? (
              <Link
                href="/admin"
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                  pathname.startsWith("/admin")
                    ? "bg-cobalt-soft text-cobalt"
                    : "text-muted hover:text-ink"
                }`}
              >
                Kelola Template &amp; Uji Model
              </Link>
            ) : (
              <Link
                href="/evaluasi"
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                  pathname.startsWith("/evaluasi")
                    ? "bg-cobalt-soft text-cobalt"
                    : "text-muted hover:text-ink"
                }`}
              >
                Info Kinerja Model
              </Link>
            )}
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden text-right sm:block">
            <div className="text-xs font-semibold text-ink">{user.name}</div>
            <div className="text-[11px] text-muted">{user.nimOrNip}</div>
          </div>

          <button
            onClick={handleLogout}
            className="rounded border border-hairline bg-sheet px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-crimson/40 hover:text-crimson"
          >
            Keluar
          </button>
        </div>
      </div>
    </header>
  );
}
