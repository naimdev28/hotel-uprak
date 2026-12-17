"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  ClipboardList,
  CreditCard,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Username atau password tidak sesuai.");
        return;
      }

      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server. Pastikan aplikasi aktif.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Left Slate Identity Panel (#263B40) */}
      <aside className="hidden lg:flex lg:col-span-5 bg-[var(--slate)] text-[var(--ink-on-slate)] p-12 flex-col justify-between border-r border-[var(--slate-deep)]">
        <div className="leading-none">
          <div className="font-brand text-[34px] text-white">Yeoyu</div>
          <div className="text-[10px] uppercase tracking-[0.22em] text-[var(--ink-on-slate-muted)] mt-1.5">
            Hotel Management
          </div>
        </div>

        <div className="space-y-8 max-w-md">
          <div className="space-y-3">
            <div className="w-10 h-1 bg-[var(--teal)] rounded-full" />
            <h2 className="font-brand text-4xl leading-tight text-white">
              Temukan ketenangan di tengah kesibukan
            </h2>
            <p className="text-sm leading-relaxed text-[#c6d6d7]">
              Kelola ketersediaan kamar, proses check-in dan check-out tamu,
              hingga laporan okupansi harian sesuai peran masing-masing staf.
            </p>
          </div>

          <dl className="space-y-4 pt-6 border-t border-[var(--slate-border)] text-sm">
            <div className="flex items-start gap-3">
              <ShieldCheck
                aria-hidden="true"
                className="w-4 h-4 text-[var(--soft-teal)] mt-0.5 shrink-0"
              />
              <div>
                <dt className="font-semibold text-white">Admin</dt>
                <dd className="text-xs text-[var(--ink-on-slate-muted)] mt-0.5">
                  Master data kamar, tarif, dan pengaturan akun staf
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ClipboardList
                aria-hidden="true"
                className="w-4 h-4 text-[var(--soft-teal)] mt-0.5 shrink-0"
              />
              <div>
                <dt className="font-semibold text-white">Petugas Front Desk</dt>
                <dd className="text-xs text-[var(--ink-on-slate-muted)] mt-0.5">
                  Denah kamar, reservasi, check-in, check-out, dan folio tamu
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BarChart3
                aria-hidden="true"
                className="w-4 h-4 text-[var(--soft-teal)] mt-0.5 shrink-0"
              />
              <div>
                <dt className="font-semibold text-white">Manajer</dt>
                <dd className="text-xs text-[var(--ink-on-slate-muted)] mt-0.5">
                  Monitoring okupansi, rata-rata tarif (ADR), dan laporan
                </dd>
              </div>
            </div>
          </dl>
        </div>

        <div className="text-xs text-[var(--ink-on-slate-muted)] pt-4 border-t border-[var(--slate-border)]">
          Akses Internal Staf · Hotel Yeoyu
        </div>
      </aside>

      {/* Right Clean Login Workspace */}
      <main className="lg:col-span-7 flex flex-col justify-center items-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile brand wordmark */}
          <div className="lg:hidden space-y-1">
            <div className="font-brand text-3xl leading-none text-[var(--slate)]">
              Yeoyu
            </div>
            <p className="text-xs text-[var(--ink-secondary)]">
              Temukan ketenangan di tengah kesibukan
            </p>
          </div>

          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--slate)]">
              Masuk ke Sistem
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Gunakan kredensial akun staf Anda untuk melanjutkan.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="panel-surface p-6 sm:p-7 space-y-5"
          >
            {error && (
              <div
                role="alert"
                className="animate-panel-in flex items-start gap-2.5 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-3.5 py-2.5 text-sm text-[#9b2c2c]"
              >
                <AlertCircle
                  aria-hidden="true"
                  className="w-4 h-4 mt-0.5 shrink-0"
                />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="username"
                className="block text-xs font-semibold text-[var(--slate)]"
              >
                Username atau Email
              </label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username atau email"
                className="field-input"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-xs font-semibold text-[var(--slate)]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="field-input pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword ? "Sembunyikan password" : "Tampilkan password"
                  }
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-[var(--ink-secondary)] hover:text-[var(--slate)] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff aria-hidden="true" className="w-4 h-4" />
                  ) : (
                    <Eye aria-hidden="true" className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5"
            >
              <span>{submitting ? "Memverifikasi..." : "Masuk"}</span>
              <ArrowRight aria-hidden="true" className="w-4 h-4" />
            </button>
          </form>

          <div className="panel-surface px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CreditCard
                aria-hidden="true"
                className="w-4 h-4 text-[var(--teal)] shrink-0"
              />
              <div className="text-xs leading-snug">
                <div className="font-semibold text-[var(--slate)]">
                  Pembayaran Reservasi Tamu
                </div>
                <div className="text-[var(--ink-secondary)]">
                  Unggah bukti bayar QRIS atau transfer bank
                </div>
              </div>
            </div>
            <Link
              href="/pembayaran"
              className="text-xs font-semibold text-[var(--teal)] hover:underline whitespace-nowrap"
            >
              Buka Portal →
            </Link>
          </div>

          <div className="text-center">
            <Link
              href="/"
              className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--slate)] hover:underline"
            >
              ← Kembali ke Beranda Tamu Hotel Yeoyu
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
