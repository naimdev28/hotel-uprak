"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  LogIn,
  Plus,
  QrCode,
  Search,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { AppShell } from "./AppShell";
import {
  PaymentMethodBadge,
  PaymentStatusBadge,
  ReservationStatusBadge,
} from "./StatusBadge";
import { TablePagination } from "./RoomVisuals";
import { PaymentProofDrawer } from "./PaymentProofDrawer";
import {
  formatDateTimeId,
  formatRupiah,
  GATEWAY_CHANNEL_LABELS,
} from "@/lib/format";
import type {
  BankAccountRecord,
  PaymentMethod,
  PaymentRecord,
  PaymentSettingsRecord,
  ReservationRecord,
  SessionUser,
} from "@/lib/types";

const PAGE_SIZE = 10;

export function PetugasPaymentsView({ user }: { user: SessionUser }) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [qris, setQris] = useState<PaymentSettingsRecord | null>(null);
  const [bankAccounts, setBankAccounts] = useState<BankAccountRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedPayment, setSelectedPayment] = useState<PaymentRecord | null>(
    null
  );
  const [checkingInId, setCheckingInId] = useState<number | null>(null);

  // Assisted walk-in payment upload form
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [reservationId, setReservationId] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("qris");
  const [bankAccountId, setBankAccountId] = useState("");
  const [payerName, setPayerName] = useState("");
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [payRes, resRes, setRes] = await Promise.all([
        fetch("/api/payments"),
        fetch("/api/reservations"),
        fetch("/api/payment-settings?activeOnly=1"),
      ]);
      const payData = await payRes.json();
      const resData = await resRes.json();
      const setData = await setRes.json();

      if (!payRes.ok)
        throw new Error(payData.error || "Gagal memuat data pembayaran.");
      if (!resRes.ok)
        throw new Error(resData.error || "Gagal memuat data reservasi.");

      setPayments(payData.payments || []);
      setReservations(resData.reservations || []);
      const activeQris: PaymentSettingsRecord | null = setData.qris || null;
      const activeBanks: BankAccountRecord[] = setData.bankAccounts || [];
      setQris(activeQris);
      setBankAccounts(activeBanks);

      if (!activeQris && activeBanks.length > 0) {
        setMethod("bank_transfer");
      }
      if (activeBanks.length > 0 && !bankAccountId) {
        setBankAccountId(String(activeBanks[0].id));
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data verifikasi."
      );
    } finally {
      setLoading(false);
    }
  }, [bankAccountId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const payableReservations = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.status !== "cancelled" &&
          (r.payment_status === "unpaid" ||
            r.payment_status === "rejected" ||
            !r.payment_status)
      ),
    [reservations]
  );

  const selectedReservation = payableReservations.find(
    (r) => String(r.id) === reservationId
  );

  const counts = useMemo(
    () => ({
      all: payments.length,
      pending_payment: payments.filter((p) => p.status === "pending_payment")
        .length,
      pending_verification: payments.filter(
        (p) => p.status === "pending_verification"
      ).length,
      paid: payments.filter((p) => p.status === "paid").length,
      expired: payments.filter((p) => p.status === "expired").length,
      failed: payments.filter(
        (p) => p.status === "failed" || p.status === "rejected"
      ).length,
      rejected: payments.filter((p) => p.status === "rejected").length,
      paidTotal: payments
        .filter((p) => p.status === "paid")
        .reduce((sum, p) => sum + Number(p.amount || 0), 0),
    }),
    [payments]
  );

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      const matchStatus = statusFilter === "all" || p.status === statusFilter;
      const matchQuery =
        !q ||
        p.booking_code.toLowerCase().includes(q) ||
        p.guest_name.toLowerCase().includes(q) ||
        p.room_number.toLowerCase().includes(q) ||
        (p.gateway_transaction_id || "").toLowerCase().includes(q) ||
        (p.gateway_order_id || "").toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [payments, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE));
  const paginatedPayments = filteredPayments.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  async function handleQuickCheckIn(payment: PaymentRecord) {
    setCheckingInId(payment.reservation_id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/reservations/${payment.reservation_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "checked_in" }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memproses check-in.");
      }
      setNotice(
        `Tamu ${payment.guest_name} (${payment.booking_code}) berhasil Check-In ke Kamar ${payment.room_number}.`
      );
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses check-in."
      );
    } finally {
      setCheckingInId(null);
    }
  }

  async function handleStaffUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedReservation) {
      setError("Pilih reservasi terlebih dahulu.");
      return;
    }
    if (!proofFile) {
      setError("Pilih file bukti pembayaran terlebih dahulu.");
      return;
    }
    if (method === "qris" && !qris?.qris_image_url) {
      setError("QRIS belum dikonfigurasi oleh Admin.");
      return;
    }
    if (method === "bank_transfer" && !bankAccountId) {
      setError("Pilih rekening bank tujuan.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const fd = new FormData();
      fd.append("file", proofFile);
      fd.append("purpose", "payment_proof");
      fd.append("booking_code", selectedReservation.booking_code);

      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        body: fd,
      });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok) {
        throw new Error(uploadJson.error || "Gagal mengunggah bukti bayar.");
      }

      const payRes = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservation_id: selectedReservation.id,
          payment_method: method,
          bank_account_id:
            method === "bank_transfer" ? Number(bankAccountId) : null,
          payer_name: payerName.trim() || selectedReservation.guest_name,
          proof_url: uploadJson.url,
          proof_pathname: uploadJson.pathname,
          proof_content_type: uploadJson.contentType,
          notes: notes.trim() || null,
        }),
      });
      const payJson = await payRes.json();
      if (!payRes.ok) {
        throw new Error(payJson.error || "Gagal menyimpan pembayaran.");
      }

      setShowUploadForm(false);
      setReservationId("");
      setPayerName("");
      setNotes("");
      setProofFile(null);
      setStatusFilter("pending_verification");
      setNotice(
        `Bukti pembayaran booking ${selectedReservation.booking_code} berhasil diunggah (Menunggu Verifikasi).`
      );
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan pembayaran."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      user={user}
      title="Verifikasi Pembayaran"
      subtitle="Periksa bukti pembayaran QRIS maupun Transfer Bank dari tamu dan nyatakan Lunas atau Ditolak."
      actions={
        <button
          type="button"
          onClick={() => {
            setShowUploadForm((prev) => !prev);
            setError(null);
          }}
          className="btn-primary"
        >
          <Plus aria-hidden="true" className="w-4 h-4" />
          <span>Input Pembayaran Tamu</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Top Unboxed Metrics Strip */}
        <section
          aria-label="Ringkasan antrean verifikasi"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-b border-[var(--border)] pb-5"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <Clock aria-hidden="true" className="w-3.5 h-3.5 text-[#d69e2e]" />
              <span>Menunggu Verifikasi</span>
            </div>
            <div className="font-mono-code text-2xl font-bold text-[#8a580c]">
              {loading ? "—" : counts.pending_verification}
            </div>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <CheckCircle2
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--teal)]"
              />
              <span>Lunas</span>
            </div>
            <div className="font-mono-code text-2xl font-bold text-[#175e5b]">
              {loading ? "—" : counts.paid}
            </div>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <XCircle aria-hidden="true" className="w-3.5 h-3.5 text-[#c53030]" />
              <span>Ditolak</span>
            </div>
            <div className="font-mono-code text-2xl font-bold text-[#9b2c2c]">
              {loading ? "—" : counts.rejected}
            </div>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <BadgeCheck
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--teal)]"
              />
              <span>Total Terverifikasi</span>
            </div>
            <div className="font-mono-code text-xl font-bold text-[var(--slate)]">
              {loading ? "—" : formatRupiah(counts.paidTotal)}
            </div>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="animate-panel-in flex items-start justify-between gap-3 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-4 py-3 text-sm text-[#9b2c2c]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                aria-hidden="true"
                className="w-4 h-4 mt-0.5 shrink-0"
              />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Tutup pesan error"
              className="p-0.5 rounded hover:bg-rose-100 cursor-pointer"
            >
              <X aria-hidden="true" className="w-4 h-4" />
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="animate-panel-in flex items-start justify-between gap-3 rounded-[6px] border border-[var(--soft-teal)] bg-[var(--soft-teal-tint)] px-4 py-3 text-sm text-[#175e5b]"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                aria-hidden="true"
                className="w-4 h-4 mt-0.5 shrink-0 text-[var(--teal)]"
              />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Tutup notifikasi"
              className="p-0.5 rounded hover:bg-[#d7eeec] cursor-pointer"
            >
              <X aria-hidden="true" className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Assisted Payment Upload Form for Front Desk */}
        {showUploadForm && (
          <form
            onSubmit={handleStaffUpload}
            className="panel-elevated animate-panel-in p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
              <div>
                <h2 className="text-base font-bold text-[var(--slate)]">
                  Unggah Bukti Pembayaran Tamu (Front Desk)
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  Tunjukkan QRIS atau nomor rekening hotel kepada tamu, lalu
                  unggah bukti bayar untuk dicatat dalam sistem.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowUploadForm(false)}
                aria-label="Tutup formulir"
                className="p-1.5 rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>

            {payableReservations.length === 0 ? (
              <div className="rounded-[6px] bg-[var(--surface-muted)] border border-[var(--border)] px-4 py-3 text-xs text-[var(--ink-secondary)]">
                Semua reservasi aktif saat ini sudah memiliki pembayaran Lunas
                atau sedang Menunggu Verifikasi.
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="staff-pay-res"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Pilih Reservasi
                    </label>
                    <select
                      id="staff-pay-res"
                      required
                      value={reservationId}
                      onChange={(e) => {
                        setReservationId(e.target.value);
                        const found = payableReservations.find(
                          (r) => String(r.id) === e.target.value
                        );
                        if (found) setPayerName(found.guest_name);
                      }}
                      className="field-input"
                    >
                      <option value="">-- Pilih kode booking --</option>
                      {payableReservations.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.booking_code} · {r.guest_name} (Kamar{" "}
                          {r.room_number}) — {formatRupiah(r.total_price)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="staff-pay-method"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Metode Pembayaran
                    </label>
                    <select
                      id="staff-pay-method"
                      value={method}
                      onChange={(e) =>
                        setMethod(e.target.value as PaymentMethod)
                      }
                      className="field-input"
                    >
                      <option value="qris">
                        QRIS {qris ? "(Tersedia)" : "(Belum diatur Admin)"}
                      </option>
                      <option value="bank_transfer">
                        Transfer Bank ({bankAccounts.length} rekening)
                      </option>
                    </select>
                  </div>
                </div>

                {/* Live QRIS / Bank Info Preview to show guest at Front Desk */}
                {method === "qris" ? (
                  qris?.qris_image_url ? (
                    <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] p-4 flex flex-col sm:flex-row items-center gap-4">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qris.qris_image_url}
                        alt="QRIS Hotel Yeoyu"
                        className="w-36 h-36 object-contain bg-white p-2 rounded-[4px] border border-[var(--border)]"
                      />
                      <div className="text-xs space-y-1">
                        <div className="inline-flex items-center gap-1.5 font-bold text-[var(--slate)]">
                          <QrCode
                            aria-hidden="true"
                            className="w-3.5 h-3.5 text-[var(--teal)]"
                          />
                          <span>{qris.qris_merchant_name || "QRIS Hotel Yeoyu"}</span>
                        </div>
                        {selectedReservation && (
                          <div className="font-mono-code text-base font-bold text-[var(--teal)]">
                            Total: {formatRupiah(selectedReservation.total_price)}
                          </div>
                        )}
                        {qris.qris_notes && (
                          <p className="text-[var(--ink-secondary)]">
                            {qris.qris_notes}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-[6px] border border-[#f0d8a8] bg-[#fef6e7] px-4 py-3 text-xs text-[#8a580c]">
                      Gambar QRIS belum diunggah oleh Admin. Minta Admin
                      mengaturnya di menu <strong>Manajemen Pembayaran</strong>.
                    </div>
                  )
                ) : bankAccounts.length > 0 ? (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="staff-pay-bank"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Rekening Bank Tujuan
                    </label>
                    <select
                      id="staff-pay-bank"
                      required
                      value={bankAccountId}
                      onChange={(e) => setBankAccountId(e.target.value)}
                      className="field-input"
                    >
                      {bankAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.bank_name} — {acc.account_number} (a.n.{" "}
                          {acc.account_holder})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="rounded-[6px] border border-[#f0d8a8] bg-[#fef6e7] px-4 py-3 text-xs text-[#8a580c]">
                    Belum ada rekening bank aktif. Minta Admin menambahkannya di
                    menu <strong>Manajemen Pembayaran</strong>.
                  </div>
                )}

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="staff-pay-payer"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Nama Pengirim
                    </label>
                    <input
                      id="staff-pay-payer"
                      type="text"
                      value={payerName}
                      onChange={(e) => setPayerName(e.target.value)}
                      placeholder="Nama pengirim"
                      className="field-input"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="staff-pay-file"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      File Bukti Pembayaran (JPG/PNG/PDF)
                    </label>
                    <input
                      id="staff-pay-file"
                      type="file"
                      required
                      accept="image/png,image/jpeg,image/webp,application/pdf"
                      onChange={(e) =>
                        setProofFile(e.target.files?.[0] || null)
                      }
                      className="field-input file:mr-2 file:rounded-[4px] file:border-0 file:bg-[var(--soft-teal-tint)] file:px-2.5 file:py-0.5 file:text-xs file:font-semibold file:text-[#175e5b] cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="staff-pay-notes"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Catatan (opsional)
                    </label>
                    <input
                      id="staff-pay-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Catatan singkat"
                      className="field-input"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowUploadForm(false)}
                    className="btn-secondary"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={
                      saving ||
                      (method === "qris" && !qris?.qris_image_url) ||
                      (method === "bank_transfer" && bankAccounts.length === 0)
                    }
                    className="btn-primary"
                  >
                    <Upload aria-hidden="true" className="w-4 h-4" />
                    <span>{saving ? "Mengunggah..." : "Simpan Bukti Bayar"}</span>
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* Verification Table */}
        <section className="panel-surface overflow-hidden">
          <div className="p-4 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                aria-label="Cari kode booking, tamu, atau nomor kamar"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode booking, nama tamu, atau kamar..."
                className="field-input pl-9 py-1.5"
              />
            </div>

            <div className="flex items-center gap-4 overflow-x-auto">
              {[
                { key: "all", label: "Semua", count: counts.all },
                {
                  key: "pending_payment",
                  label: "Menunggu Pembayaran",
                  count: counts.pending_payment,
                },
                {
                  key: "pending_verification",
                  label: "Menunggu Verifikasi",
                  count: counts.pending_verification,
                },
                { key: "paid", label: "Berhasil", count: counts.paid },
                {
                  key: "expired",
                  label: "Kedaluwarsa",
                  count: counts.expired,
                },
                {
                  key: "failed",
                  label: "Gagal",
                  count: payments.filter((p) => p.status === "failed").length,
                },
                { key: "rejected", label: "Ditolak", count: counts.rejected },
              ].map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setStatusFilter(tab.key)}
                    className={`pb-1 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--teal)] text-[var(--slate)]"
                        : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--slate)]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`ml-1 font-mono-code text-[11px] ${
                        active
                          ? "text-[var(--teal)]"
                          : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                  <th scope="col" className="py-3 px-4">
                    Pemesan &amp; Booking
                  </th>
                  <th scope="col" className="py-3 px-4">
                    Kamar
                  </th>
                  <th scope="col" className="py-3 px-4">
                    ID Transaksi
                  </th>
                  <th scope="col" className="py-3 px-4">
                    Metode
                  </th>
                  <th scope="col" className="py-3 px-4 text-right">
                    Total Pembayaran
                  </th>
                  <th scope="col" className="py-3 px-4">
                    Status
                  </th>
                  <th scope="col" className="py-3 px-4 text-right">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-5 px-4">
                      <div className="h-4 bg-[#e8eeee] rounded-[4px] animate-pulse" />
                    </td>
                  </tr>
                ) : paginatedPayments.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="py-12 px-4 text-center text-sm text-[var(--ink-secondary)]"
                    >
                      {statusFilter === "pending_verification"
                        ? "Tidak ada pembayaran yang menunggu verifikasi saat ini."
                        : "Belum ada data pembayaran yang cocok."}
                    </td>
                  </tr>
                ) : (
                  paginatedPayments.map((p) => (
                    <tr
                      key={p.id}
                      className="hover:bg-[var(--surface-muted)] transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-mono-code text-xs font-semibold text-[var(--teal)]">
                          {p.booking_code}
                        </div>
                        <div className="font-medium text-[var(--slate)]">
                          {p.guest_name}
                        </div>
                        <div className="text-[11px] text-[var(--ink-secondary)]">
                          {formatDateTimeId(p.paid_at || p.created_at)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono-code text-xs font-semibold text-[var(--slate)]">
                          {p.room_number}
                        </div>
                        <div className="text-xs text-[var(--ink-secondary)]">
                          {p.room_type}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div
                          className="font-mono-code text-xs text-[var(--slate)] max-w-[170px] truncate"
                          title={
                            p.gateway_transaction_id ||
                            p.gateway_order_id ||
                            `PAY-${p.id}`
                          }
                        >
                          {p.gateway_transaction_id ||
                            p.gateway_order_id ||
                            `PAY-${p.id}`}
                        </div>
                        <div className="text-[11px] text-[var(--ink-secondary)]">
                          {p.gateway_provider ? "Simulasi Online" : "Manual"}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <PaymentMethodBadge method={p.payment_method} />
                        {p.gateway_bank && p.gateway_bank !== "qris" ? (
                          <div className="text-[11px] text-[var(--ink-secondary)] mt-1">
                            {GATEWAY_CHANNEL_LABELS[p.gateway_bank] ||
                              p.bank_name_snapshot}
                          </div>
                        ) : p.payment_method === "bank_transfer" &&
                          p.bank_name_snapshot ? (
                          <div className="inline-flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] mt-1 ml-1.5">
                            <Building2
                              aria-hidden="true"
                              className="w-3 h-3"
                            />
                            <span>{p.bank_name_snapshot}</span>
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-code text-xs font-semibold text-[var(--slate)] whitespace-nowrap">
                        {formatRupiah(p.amount)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <PaymentStatusBadge status={p.status} />
                          {p.status === "paid" && p.reservation_status && (
                            <ReservationStatusBadge
                              status={p.reservation_status}
                            />
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {p.status === "paid" &&
                            p.reservation_status === "reserved" && (
                              <button
                                type="button"
                                disabled={checkingInId === p.reservation_id}
                                onClick={() => handleQuickCheckIn(p)}
                                className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--teal)] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--teal-hover)] disabled:opacity-50 cursor-pointer"
                              >
                                <LogIn aria-hidden="true" className="w-3.5 h-3.5" />
                                <span>
                                  {checkingInId === p.reservation_id
                                    ? "..."
                                    : "Check-In"}
                                </span>
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => setSelectedPayment(p)}
                            className={
                              p.status === "pending_verification"
                                ? "inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--teal)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--teal-hover)] cursor-pointer"
                                : "inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--slate)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                            }
                          >
                            <Eye aria-hidden="true" className="w-3.5 h-3.5" />
                            <span>
                              {p.gateway_provider
                                ? "Detail"
                                : p.status === "pending_verification"
                                ? "Periksa & Verifikasi"
                                : "Lihat Bukti"}
                            </span>
                          </button>
                        </div>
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
            totalItems={filteredPayments.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </section>
      </div>

      <PaymentProofDrawer
        payment={selectedPayment}
        canVerify
        onClose={() => setSelectedPayment(null)}
        onVerified={async (msg) => {
          setNotice(msg);
          await loadData();
        }}
      />
    </AppShell>
  );
}
