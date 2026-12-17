"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
  BedDouble,
  CheckCircle2,
  ClipboardList,
  Clock,
  CreditCard,
  DoorOpen,
  Layers,
  Printer,
  RefreshCw,
  TrendingUp,
  UserCheck,
  Wrench,
  X,
} from "lucide-react";
import { AppShell } from "./AppShell";
import {
  PaymentMethodBadge,
  PaymentStatusBadge,
  ReservationStatusBadge,
  RoomTypeLabel,
} from "./StatusBadge";
import {
  BoutiqueSuiteIllustration,
  OccupancyDonutChart,
  RoomTypeThumbnail,
  TablePagination,
} from "./RoomVisuals";
import { formatDateId, formatRupiah } from "@/lib/format";
import type {
  PaymentMethod,
  PaymentStatus,
  ReservationStatus,
  SessionUser,
} from "@/lib/types";

const PAGE_SIZE = 10;

interface ReportPayload {
  occupancy: {
    totalRooms: number;
    available: number;
    occupied: number;
    cleaning: number;
    maintenance: number;
    occupancyRate: number;
  };
  summary: {
    total_revenue: number;
    total_bookings: number;
    active_stays: number;
    completed_stays: number;
    reserved_stays: number;
    cancelled_stays: number;
  };
  revenueByType: {
    room_type: string;
    total_bookings: number;
    total_nights: number;
    total_revenue: number;
  }[];
  paymentSummary?: {
    verified_revenue: number;
    pending_revenue: number;
    paid_count: number;
    pending_count: number;
    rejected_count: number;
  };
  revenueByPaymentMethod?: {
    payment_method: PaymentMethod;
    total_transactions: number;
    total_revenue: number;
  }[];
  recentTransactions: {
    id: number;
    booking_code: string;
    guest_name: string;
    room_number: string;
    room_type: string;
    check_in_date: string;
    check_out_date: string;
    nights: number;
    total_price: number;
    status: ReservationStatus;
    handled_by_name: string | null;
    payment_status?: PaymentStatus;
    payment_method?: PaymentMethod | null;
  }[];
}

function isoDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function firstDayOfMonthIso(): string {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

export function ManajerReportsView({ user }: { user: SessionUser }) {
  const [data, setData] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [activePreset, setActivePreset] = useState<
    "all" | "today" | "7d" | "month" | "custom"
  >("all");

  const loadReports = useCallback(async (from: string, to: string) => {
    setLoading(true);
    setError(null);
    setPage(1);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
      const url = `/api/reports${qs.toString() ? `?${qs.toString()}` : ""}`;
      const res = await fetch(url);
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || "Gagal memuat laporan.");
      setData(payload);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal memuat laporan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports("", "");
  }, [loadReports]);

  function applyPreset(preset: "all" | "today" | "7d" | "month") {
    const today = isoDateOffset(0);
    let f = "";
    let t = "";
    if (preset === "today") {
      f = today;
      t = today;
    } else if (preset === "7d") {
      f = isoDateOffset(-6);
      t = today;
    } else if (preset === "month") {
      f = firstDayOfMonthIso();
      t = today;
    }
    setActivePreset(preset);
    setFromDate(f);
    setToDate(t);
    loadReports(f, t);
  }

  function handleApplyFilter(e: React.FormEvent) {
    e.preventDefault();
    if (fromDate && toDate && fromDate > toDate) {
      setError("Tanggal awal tidak boleh melebihi tanggal akhir.");
      return;
    }
    setActivePreset("custom");
    loadReports(fromDate, toDate);
  }

  const adr = useMemo(() => {
    if (!data) return 0;
    const totalNights = data.revenueByType.reduce(
      (sum, row) => sum + Number(row.total_nights || 0),
      0
    );
    const totalRev = Number(data.summary.total_revenue || 0);
    return totalNights > 0 ? Math.round(totalRev / totalNights) : 0;
  }, [data]);

  const careCount =
    (data?.occupancy.cleaning ?? 0) + (data?.occupancy.maintenance ?? 0);

  const transactions = data?.recentTransactions || [];
  const totalPages = Math.max(1, Math.ceil(transactions.length / PAGE_SIZE));
  const paginatedTransactions = transactions.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <AppShell
      user={user}
      title="Laporan & Monitoring Hotel"
      subtitle="Pantau tingkat okupansi, rata-rata tarif per malam (ADR), dan pendapatan operasional."
      actions={
        <button
          type="button"
          onClick={() => window.print()}
          className="btn-secondary"
        >
          <Printer aria-hidden="true" className="w-4 h-4 text-[var(--teal)]" />
          <span>Cetak Laporan</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Print-only header */}
        <div className="hidden print:block border-b border-[var(--border-strong)] pb-4 mb-4">
          <h1 className="text-xl font-bold text-[var(--slate)]">
            Laporan Operasional — Hotel Yeoyu
          </h1>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Dicetak oleh: {user.name} ({user.role})
            {fromDate || toDate
              ? ` · Periode: ${fromDate || "Awal"} s.d. ${toDate || "Sekarang"}`
              : " · Periode: Semua waktu"}
          </p>
        </div>

        {/* Unboxed Period Filter & Presets directly on canvas */}
        <form
          onSubmit={handleApplyFilter}
          className="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--border)] pb-4"
        >
          <div className="flex items-center gap-4 overflow-x-auto">
            {[
              { key: "all", label: "Semua Periode" },
              { key: "today", label: "Hari Ini" },
              { key: "7d", label: "7 Hari Terakhir" },
              { key: "month", label: "Bulan Ini" },
            ].map((p) => {
              const active = activePreset === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    applyPreset(p.key as "all" | "today" | "7d" | "month")
                  }
                  className={`pb-2 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                    active
                      ? "border-[var(--teal)] text-[var(--slate)]"
                      : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--slate)]"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="report-from"
                className="block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Dari
              </label>
              <input
                id="report-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="field-input w-auto py-1.5 tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="report-to"
                className="block text-xs font-medium text-[var(--ink-secondary)]"
              >
                Sampai
              </label>
              <input
                id="report-to"
                type="date"
                min={fromDate || undefined}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="field-input w-auto py-1.5 tabular-nums"
              />
            </div>
            <button type="submit" className="btn-primary py-1.5 text-xs">
              Terapkan
            </button>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="no-print animate-panel-in flex items-center justify-between gap-3 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-4 py-3 text-sm text-[#9b2c2c]"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle aria-hidden="true" className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => loadReports(fromDate, toDate)}
                className="inline-flex items-center gap-1 rounded-[4px] bg-white px-2.5 py-1 text-xs font-semibold text-[#9b2c2c] border border-[#f5c2c7] hover:bg-rose-50 cursor-pointer"
              >
                <RefreshCw aria-hidden="true" className="w-3 h-3" />
                <span>Coba Lagi</span>
              </button>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Tutup pesan error"
                className="p-0.5 rounded hover:bg-rose-100 cursor-pointer"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* TOP UNIFIED OVERVIEW PANEL */}
        <section
          aria-label="Grafik okupansi dan performa finansial"
          className="panel-surface grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]"
        >
          <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-6">
            <OccupancyDonutChart
              available={data?.occupancy.available ?? 0}
              occupied={data?.occupancy.occupied ?? 0}
              care={careCount}
              total={data?.occupancy.totalRooms ?? 0}
            />

            <div className="flex-1 w-full space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
                  <BedDouble
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>Inventaris Kamar</span>
                </div>
                <span className="font-mono-code text-xs font-semibold text-[var(--slate)]">
                  {data?.occupancy.totalRooms ?? 0} unit
                </span>
              </div>

              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <DoorOpen
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#278c88]"
                    />
                    <span>Tersedia</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#175e5b]">
                    {data?.occupancy.available ?? 0}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <UserCheck
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#2b6cb0]"
                    />
                    <span>Terisi</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#234866]">
                    {data?.occupancy.occupied ?? 0}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <Wrench
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#d69e2e]"
                    />
                    <span>Perawatan</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#8a580c]">
                    {careCount}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-6 sm:divide-x sm:divide-[var(--border)] items-center">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                <Banknote
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--teal)]"
                />
                <span>Total Pendapatan</span>
              </div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums text-[var(--slate)] break-words">
                {loading
                  ? "—"
                  : formatRupiah(Number(data?.summary.total_revenue || 0))}
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)]">
                Dari Check-In &amp; Check-Out
              </div>
            </div>

            <div className="sm:pl-6 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                <TrendingUp
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--teal)]"
                />
                <span>Rata-rata Tarif (ADR)</span>
              </div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums text-[var(--teal)]">
                {loading ? "—" : formatRupiah(adr)}
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)]">
                Per malam terjual
              </div>
            </div>

            <div className="sm:pl-6 space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                <ClipboardList
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--teal)]"
                />
                <span>Total Transaksi</span>
              </div>
              <div className="text-xl sm:text-2xl font-bold tabular-nums text-[var(--slate)]">
                {loading ? "—" : Number(data?.summary.total_bookings || 0)}
              </div>
              <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                {data
                  ? `${Number(data.summary.active_stays || 0)} aktif · ${Number(
                      data.summary.completed_stays || 0
                    )} selesai`
                  : "—"}
              </div>
            </div>
          </div>
        </section>

        {/* MIDDLE ANALYTICAL SPLIT: Unboxed Status Bars (Left) + White Revenue Table (Right) */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 pt-2 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-[0.07em] text-[var(--slate)]">
              Distribusi Status Kamar
            </h2>
            <div className="space-y-4 pt-3 border-t border-[var(--border)]">
              {[
                {
                  label: "Tersedia",
                  count: data?.occupancy.available ?? 0,
                  bar: "bg-[#278c88]",
                },
                {
                  label: "Terisi",
                  count: data?.occupancy.occupied ?? 0,
                  bar: "bg-[#2b6cb0]",
                },
                {
                  label: "Pembersihan",
                  count: data?.occupancy.cleaning ?? 0,
                  bar: "bg-[#d69e2e]",
                },
                {
                  label: "Perbaikan",
                  count: data?.occupancy.maintenance ?? 0,
                  bar: "bg-[#c53030]",
                },
              ].map((item) => {
                const total = data?.occupancy.totalRooms || 0;
                const pct =
                  total > 0 ? Math.round((item.count / total) * 100) : 0;
                return (
                  <div key={item.label} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[var(--slate)]">
                        {item.label}
                      </span>
                      <span className="font-mono-code text-[var(--ink-secondary)]">
                        {item.count} unit ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-[2px] bg-[#e2e8e8] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${item.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="lg:col-span-7 panel-surface overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[var(--border)] bg-[var(--surface-muted)]">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.07em] text-[var(--slate)]">
                <Layers
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--teal)]"
                />
                <span>Pendapatan per Kategori Kamar</span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                    <th scope="col" className="py-2.5 px-4">
                      Kategori Kamar
                    </th>
                    <th scope="col" className="py-2.5 px-4 text-right">
                      Booking
                    </th>
                    <th scope="col" className="py-2.5 px-4 text-right">
                      Malam
                    </th>
                    <th scope="col" className="py-2.5 px-4 text-right">
                      Pendapatan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {loading ? (
                    <tr>
                      <td colSpan={4} className="py-4 px-4">
                        <div className="h-4 bg-[#e8eeee] rounded-[4px] animate-pulse" />
                      </td>
                    </tr>
                  ) : (data?.revenueByType || []).length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 px-4 text-center text-xs text-[var(--ink-secondary)]"
                      >
                        Belum ada data kamar yang terdaftar di database.
                      </td>
                    </tr>
                  ) : (
                    (data?.revenueByType || []).map((row) => (
                      <tr
                        key={row.room_type}
                        className="hover:bg-[var(--surface-muted)]"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <RoomTypeThumbnail
                              type={row.room_type}
                              size="sm"
                            />
                            <RoomTypeLabel type={row.room_type} />
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-code text-xs">
                          {Number(row.total_bookings)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-code text-xs">
                          {Number(row.total_nights)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-code text-xs font-semibold text-[var(--slate)]">
                          {formatRupiah(Number(row.total_revenue))}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* PAYMENT REVENUE BREAKDOWN SECTION */}
        <section
          aria-label="Laporan pendapatan berdasarkan verifikasi pembayaran"
          className="panel-surface overflow-hidden"
        >
          <div className="px-4 py-3.5 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.07em] text-[var(--slate)]">
              <CreditCard
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--teal)]"
              />
              <span>Laporan Pendapatan Pembayaran (QRIS &amp; Transfer Bank)</span>
            </div>
            <span className="text-[11px] text-[var(--ink-secondary)]">
              Berdasarkan bukti pembayaran yang diverifikasi petugas
            </span>
          </div>

          <div className="grid lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]">
            <div className="lg:col-span-5 p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                  <CheckCircle2
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>Pendapatan Lunas</span>
                </div>
                <div className="font-mono-code text-xl font-bold text-[#175e5b]">
                  {loading
                    ? "—"
                    : formatRupiah(
                        Number(data?.paymentSummary?.verified_revenue || 0)
                      )}
                </div>
                <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                  {Number(data?.paymentSummary?.paid_count || 0)} transaksi
                  terverifikasi
                </div>
              </div>

              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
                  <Clock
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[#d69e2e]"
                  />
                  <span>Menunggu Verifikasi</span>
                </div>
                <div className="font-mono-code text-xl font-bold text-[#8a580c]">
                  {loading
                    ? "—"
                    : formatRupiah(
                        Number(data?.paymentSummary?.pending_revenue || 0)
                      )}
                </div>
                <div className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                  {Number(data?.paymentSummary?.pending_count || 0)} menunggu ·{" "}
                  {Number(data?.paymentSummary?.rejected_count || 0)} ditolak
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 p-5 space-y-3">
              <div className="text-xs font-semibold text-[var(--slate)]">
                Rincian Pendapatan Lunas per Metode Pembayaran
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                {(["qris", "bank_transfer"] as PaymentMethod[]).map((m) => {
                  const row = (data?.revenueByPaymentMethod || []).find(
                    (r) => r.payment_method === m
                  );
                  const totalVerified = Number(
                    data?.paymentSummary?.verified_revenue || 0
                  );
                  const methodRev = Number(row?.total_revenue || 0);
                  const pct =
                    totalVerified > 0
                      ? Math.round((methodRev / totalVerified) * 100)
                      : 0;
                  return (
                    <div
                      key={m}
                      className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <PaymentMethodBadge method={m} />
                        <span className="font-mono-code text-[11px] text-[var(--ink-secondary)]">
                          {Number(row?.total_transactions || 0)} lunas ({pct}%)
                        </span>
                      </div>
                      <div className="font-mono-code text-base font-bold text-[var(--slate)]">
                        {loading ? "—" : formatRupiah(methodRev)}
                      </div>
                      <div className="h-1.5 rounded-[2px] bg-[#e2e8e8] overflow-hidden">
                        <div
                          className={
                            m === "qris"
                              ? "h-full bg-[#278c88]"
                              : "h-full bg-[#2b6cb0]"
                          }
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM TRANSACTIONS TABLE PANEL */}
        <section className="panel-surface overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--border)] bg-[var(--surface-muted)]">
            <h2 className="text-xs font-bold uppercase tracking-[0.07em] text-[var(--slate)]">
              Riwayat Transaksi Terbaru
            </h2>
          </div>
          {!loading && transactions.length === 0 ? (
            <div className="px-6 sm:px-10 py-10 flex flex-col md:flex-row items-center md:items-start gap-8">
              <BoutiqueSuiteIllustration />
              <div className="flex-1 text-center md:text-left space-y-2">
                <h3 className="text-lg font-bold text-[var(--slate)]">
                  Belum Ada Transaksi pada Periode Ini
                </h3>
                <p className="text-sm text-[var(--ink-secondary)] max-w-md leading-relaxed">
                  Laporan pendapatan dan riwayat transaksi akan terisi otomatis
                  begitu Petugas mencatat reservasi dan check-in tamu.
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                      <th scope="col" className="py-3 px-4">
                        Kode
                      </th>
                      <th scope="col" className="py-3 px-4">
                        Tamu
                      </th>
                      <th scope="col" className="py-3 px-4">
                        Kamar
                      </th>
                      <th scope="col" className="py-3 px-4">
                        Periode
                      </th>
                      <th scope="col" className="py-3 px-4">
                        Petugas
                      </th>
                      <th scope="col" className="py-3 px-4">
                        Status
                      </th>
                      <th scope="col" className="py-3 px-4">
                        Pembayaran
                      </th>
                      <th scope="col" className="py-3 px-4 text-right">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {loading ? (
                      <tr>
                        <td colSpan={8} className="py-4 px-4">
                          <div className="h-4 bg-[#e8eeee] rounded-[4px] animate-pulse" />
                        </td>
                      </tr>
                    ) : (
                      paginatedTransactions.map((tx) => (
                        <tr
                          key={tx.id}
                          className="hover:bg-[var(--surface-muted)] transition-colors"
                        >
                          <td className="py-3.5 px-4 font-mono-code text-xs font-medium text-[var(--slate)] whitespace-nowrap">
                            {tx.booking_code}
                          </td>
                          <td className="py-3.5 px-4 font-medium text-[var(--slate)]">
                            {tx.guest_name}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <RoomTypeThumbnail
                                type={tx.room_type}
                                size="sm"
                              />
                              <div>
                                <div className="font-mono-code text-xs font-semibold text-[var(--slate)]">
                                  {tx.room_number}
                                </div>
                                <RoomTypeLabel type={tx.room_type} />
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs tabular-nums whitespace-nowrap text-[var(--ink-secondary)]">
                            {formatDateId(tx.check_in_date)} –{" "}
                            {formatDateId(tx.check_out_date)} ({tx.nights} mlm)
                          </td>
                          <td className="py-3.5 px-4 text-[var(--ink-secondary)]">
                            {tx.handled_by_name || "-"}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <ReservationStatusBadge status={tx.status} />
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="flex flex-col items-start gap-1">
                              <PaymentStatusBadge
                                status={tx.payment_status || "unpaid"}
                              />
                              {tx.payment_method && (
                                <PaymentMethodBadge method={tx.payment_method} />
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-code text-xs font-semibold text-[var(--slate)] whitespace-nowrap">
                            {formatRupiah(tx.total_price)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <TablePagination
                page={page}
                totalPages={totalPages}
                totalItems={transactions.length}
                pageSize={PAGE_SIZE}
                onPageChange={setPage}
              />
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
