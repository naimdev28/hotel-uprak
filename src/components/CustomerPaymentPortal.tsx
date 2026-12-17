"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Printer,
  QrCode,
  Search,
  Upload,
  XCircle,
} from "lucide-react";
import {
  PaymentMethodBadge,
  PaymentStatusBadge,
  ReservationStatusBadge,
} from "./StatusBadge";
import {
  formatDateId,
  formatDateTimeId,
  formatRupiah,
} from "@/lib/format";
import type {
  BankAccountRecord,
  PaymentMethod,
  PaymentRecord,
  PaymentSettingsRecord,
  ReservationStatus,
  RoomType,
} from "@/lib/types";

interface LookupPayload {
  reservation: {
    id: number;
    booking_code: string;
    guest_name: string;
    room_number: string;
    room_type: RoomType;
    check_in_date: string;
    check_out_date: string;
    nights: number;
    total_price: number;
    status: ReservationStatus;
  };
  latestPayment: PaymentRecord | null;
  paymentHistory: PaymentRecord[];
  qris: PaymentSettingsRecord | null;
  bankAccounts: BankAccountRecord[];
}

export function CustomerPaymentPortal({
  initialBookingCode = "",
}: {
  initialBookingCode?: string;
}) {
  const [codeInput, setCodeInput] = useState(initialBookingCode);
  const [loading, setLoading] = useState(Boolean(initialBookingCode));
  const [data, setData] = useState<LookupPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [method, setMethod] = useState<PaymentMethod>("qris");
  const [selectedBankId, setSelectedBankId] = useState<string>("");
  const [payerName, setPayerName] = useState("");
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const lookupBooking = useCallback(async (rawCode: string) => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) {
      setError("Masukkan kode booking Anda (contoh: HTL-2026-1234).");
      return;
    }

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch(
        `/api/payments/lookup?booking_code=${encodeURIComponent(cleaned)}`
      );
      const payload = await res.json();
      if (!res.ok) {
        setData(null);
        throw new Error(payload.error || "Kode booking tidak ditemukan.");
      }

      setData(payload);
      // Choose default available method based on Admin's real configuration
      const hasQris = Boolean(payload.qris?.qris_image_url);
      const banks: BankAccountRecord[] = payload.bankAccounts || [];
      if (hasQris) {
        setMethod("qris");
      } else if (banks.length > 0) {
        setMethod("bank_transfer");
      }
      if (banks.length > 0) {
        setSelectedBankId(String(banks[0].id));
      }
      setPayerName(payload.reservation?.guest_name || "");
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat tagihan booking."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialBookingCode) {
      lookupBooking(initialBookingCode);
    }
  }, [initialBookingCode, lookupBooking]);

  useEffect(() => {
    return () => {
      if (proofPreview) URL.revokeObjectURL(proofPreview);
    };
  }, [proofPreview]);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    if (proofPreview) {
      URL.revokeObjectURL(proofPreview);
      setProofPreview(null);
    }
    setProofFile(file);
    if (file && file.type.startsWith("image/")) {
      setProofPreview(URL.createObjectURL(file));
    }
  }

  async function handleCopyAccount(account: BankAccountRecord) {
    try {
      await navigator.clipboard.writeText(account.account_number);
      setCopiedId(account.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // ignore clipboard error
    }
  }

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!data) return;

    if (method === "qris" && !data.qris?.qris_image_url) {
      setError(
        "Metode QRIS belum dikonfigurasi oleh Admin Hotel. Silakan pilih Transfer Bank."
      );
      return;
    }
    if (method === "bank_transfer" && !selectedBankId) {
      setError("Pilih rekening bank tujuan terlebih dahulu.");
      return;
    }
    if (!proofFile) {
      setError("Unggah file bukti pembayaran terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const fd = new FormData();
      fd.append("file", proofFile);
      fd.append("purpose", "payment_proof");
      fd.append("booking_code", data.reservation.booking_code);

      const uploadRes = await fetch("/api/upload", {
        method: "POST",
        body: fd,
      });
      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok) {
        throw new Error(
          uploadJson.error || "Gagal mengunggah file bukti pembayaran."
        );
      }

      const payRes = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_code: data.reservation.booking_code,
          payment_method: method,
          bank_account_id:
            method === "bank_transfer" ? Number(selectedBankId) : null,
          payer_name: payerName.trim() || null,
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

      setProofFile(null);
      if (proofPreview) {
        URL.revokeObjectURL(proofPreview);
        setProofPreview(null);
      }
      setNotes("");
      await lookupBooking(data.reservation.booking_code);
      setNotice(
        "Bukti pembayaran berhasil diunggah. Status Anda kini Menunggu Verifikasi oleh Petugas Front Desk."
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses pembayaran."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const latest = data?.latestPayment || null;
  const currentPaymentStatus = latest?.status || "unpaid";
  const canSubmitProof =
    data &&
    data.reservation.status !== "cancelled" &&
    (currentPaymentStatus === "unpaid" || currentPaymentStatus === "rejected");

  const hasQris = Boolean(data?.qris?.qris_image_url);
  const bankAccounts = data?.bankAccounts || [];
  const selectedBank = bankAccounts.find(
    (b) => String(b.id) === selectedBankId
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col">
      {/* Top Yeoyu Brand Header */}
      <header className="no-print bg-[var(--slate)] text-white border-b border-[var(--slate-deep)]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="leading-none">
              <div className="font-brand text-[26px] text-white">Yeoyu</div>
              <div className="text-[9px] uppercase tracking-[0.2em] text-[var(--ink-on-slate-muted)] mt-0.5">
                Portal Pembayaran Tamu
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--slate-border)] bg-[var(--slate-deep)] px-3 py-1.5 text-xs font-medium text-[#d5e3e4] hover:text-white hover:bg-[var(--slate-hover)] transition-colors"
            >
              <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Beranda Hotel</span>
            </Link>
            <Link
              href="/login"
              className="text-xs font-medium text-[var(--ink-on-slate-muted)] hover:text-white transition-colors"
            >
              Login Staf
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Booking Lookup Panel */}
        <section className="no-print panel-surface p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-[var(--slate)]">
              Pembayaran Reservasi Hotel Yeoyu
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Masukkan kode booking Anda untuk melihat total tagihan, memilih
              metode pembayaran (QRIS / Transfer Bank), dan mengunggah bukti
              pembayaran.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              lookupBooking(codeInput);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                id="lookup-booking-code"
                type="text"
                aria-label="Kode Booking"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Masukkan kode booking (contoh: HTL-2026-1234)"
                className="field-input pl-9 font-mono-code uppercase"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="btn-primary shrink-0"
            >
              <span>{loading ? "Mencari..." : "Cek Tagihan"}</span>
            </button>
          </form>
        </section>

        {error && (
          <div
            role="alert"
            className="no-print animate-panel-in flex items-start gap-2.5 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-4 py-3 text-sm text-[#9b2c2c]"
          >
            <AlertCircle
              aria-hidden="true"
              className="w-4 h-4 mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="no-print animate-panel-in flex items-start gap-2.5 rounded-[6px] border border-[var(--soft-teal)] bg-[var(--soft-teal-tint)] px-4 py-3 text-sm text-[#175e5b]"
          >
            <CheckCircle2
              aria-hidden="true"
              className="w-4 h-4 mt-0.5 shrink-0 text-[var(--teal)]"
            />
            <span>{notice}</span>
          </div>
        )}

        {data && (
          <div className="space-y-6 animate-panel-in">
            {/* Booking & Bill Summary */}
            <section className="panel-surface overflow-hidden">
              <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono-code text-xs font-semibold text-[var(--teal)]">
                    {data.reservation.booking_code}
                  </div>
                  <h2 className="text-base font-bold text-[var(--slate)]">
                    Rincian Tagihan — {data.reservation.guest_name}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ReservationStatusBadge status={data.reservation.status} />
                  <PaymentStatusBadge status={currentPaymentStatus} />
                </div>
              </div>

              <div className="p-5 grid sm:grid-cols-12 gap-5 items-center">
                <dl className="sm:col-span-7 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <dt className="text-[var(--ink-secondary)]">Kamar</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--slate)]">
                      <span className="font-mono-code">
                        {data.reservation.room_number}
                      </span>{" "}
                      ({data.reservation.room_type})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-secondary)]">Durasi Inap</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--slate)] tabular-nums">
                      {data.reservation.nights} malam
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-secondary)]">Check-In</dt>
                    <dd className="mt-0.5 font-medium text-[var(--slate)] tabular-nums">
                      {formatDateId(data.reservation.check_in_date)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-secondary)]">Check-Out</dt>
                    <dd className="mt-0.5 font-medium text-[var(--slate)] tabular-nums">
                      {formatDateId(data.reservation.check_out_date)}
                    </dd>
                  </div>
                </dl>

                <div className="sm:col-span-5 rounded-[6px] bg-[var(--soft-teal-tint)]/75 border border-[var(--soft-teal)] p-4 sm:text-right">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#175e5b]">
                    Total Tagihan
                  </div>
                  <div className="font-mono-code text-2xl font-bold text-[var(--slate)] mt-1">
                    {formatRupiah(data.reservation.total_price)}
                  </div>
                  <div className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
                    Transfer / bayar sesuai nominal tepat di atas
                  </div>
                </div>
              </div>
            </section>

            {/* Status Banners */}
            {data.reservation.status === "cancelled" && (
              <div className="panel-surface p-5 flex items-start gap-3 border-[#d7e0e2] bg-[#f8fafa]">
                <XCircle
                  aria-hidden="true"
                  className="w-5 h-5 text-[var(--ink-secondary)] shrink-0 mt-0.5"
                />
                <div className="space-y-1 text-sm">
                  <div className="font-semibold text-[var(--slate)]">
                    Reservasi Dibatalkan
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    Reservasi ini telah dibatalkan sehingga tidak memerlukan
                    pembayaran.
                  </p>
                </div>
              </div>
            )}

            {latest && latest.status === "pending_verification" && (
              <section className="panel-surface p-5 sm:p-6 space-y-4 border-[#f0d8a8] bg-[#fffcf2]">
                <div className="flex items-start gap-3">
                  <Clock
                    aria-hidden="true"
                    className="w-5 h-5 text-[#d69e2e] shrink-0 mt-0.5"
                  />
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[#8a580c]">
                      Menunggu Verifikasi Petugas
                    </h3>
                    <p className="text-xs text-[#6f4b10] leading-relaxed">
                      Bukti pembayaran Anda telah diterima pada{" "}
                      <strong>{formatDateTimeId(latest.created_at)}</strong>{" "}
                      menggunakan metode{" "}
                      <strong>
                        {latest.payment_method === "qris"
                          ? "QRIS"
                          : `Transfer Bank (${latest.bank_name_snapshot})`}
                      </strong>
                      . Petugas Front Desk akan segera memeriksa dan mengonfirmasi
                      pembayaran Anda.
                    </p>
                  </div>
                </div>

                <div className="rounded-[6px] border border-[#f0d8a8] bg-white p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {latest.proof_content_type === "application/pdf" ? (
                      <FileText
                        aria-hidden="true"
                        className="w-8 h-8 text-[var(--teal)] shrink-0"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={latest.proof_url}
                        alt="Bukti pembayaran yang diunggah"
                        className="w-14 h-14 rounded-[4px] object-cover border border-[var(--border)]"
                      />
                    )}
                    <div className="text-xs">
                      <div className="font-semibold text-[var(--slate)]">
                        Bukti Pembayaran Terunggah
                      </div>
                      <div className="text-[var(--ink-secondary)] font-mono-code">
                        {formatRupiah(latest.amount)}
                      </div>
                    </div>
                  </div>
                  <a
                    href={latest.proof_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary text-xs py-1.5"
                  >
                    <span>Lihat Bukti</span>
                    <ExternalLink aria-hidden="true" className="w-3.5 h-3.5" />
                  </a>
                </div>
              </section>
            )}

            {latest && latest.status === "paid" && (
              <section className="panel-surface p-5 sm:p-6 space-y-4 border-[var(--soft-teal)] bg-[#f4fbfa]">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      aria-hidden="true"
                      className="w-5 h-5 text-[var(--teal)] shrink-0 mt-0.5"
                    />
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-[#175e5b]">
                        Pembayaran Terverifikasi — Lunas
                      </h3>
                      <p className="text-xs text-[#264c4a] leading-relaxed">
                        Terima kasih! Pembayaran Anda sebesar{" "}
                        <strong className="font-mono-code">
                          {formatRupiah(latest.amount)}
                        </strong>{" "}
                        telah diverifikasi pada{" "}
                        <strong>{formatDateTimeId(latest.verified_at)}</strong>
                        {latest.verified_by_name
                          ? ` oleh ${latest.verified_by_name}`
                          : ""}
                        .
                      </p>
                      {latest.verification_note && (
                        <p className="text-xs text-[#175e5b] italic">
                          Catatan petugas: &ldquo;{latest.verification_note}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="no-print btn-secondary text-xs py-1.5"
                  >
                    <Printer aria-hidden="true" className="w-3.5 h-3.5" />
                    <span>Cetak Bukti Lunas</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--soft-teal)] text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-[var(--ink-secondary)]">Metode:</span>
                    <PaymentMethodBadge method={latest.payment_method} />
                    {latest.payment_method === "bank_transfer" &&
                      latest.bank_name_snapshot && (
                        <span className="text-[var(--slate)] font-medium">
                          {latest.bank_name_snapshot} ·{" "}
                          <span className="font-mono-code">
                            {latest.account_number_snapshot}
                          </span>
                        </span>
                      )}
                  </div>
                  <a
                    href={latest.proof_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="no-print inline-flex items-center gap-1 font-semibold text-[var(--teal)] hover:underline"
                  >
                    <span>Lihat Bukti Bayar</span>
                    <ExternalLink aria-hidden="true" className="w-3 h-3" />
                  </a>
                </div>
              </section>
            )}

            {latest && latest.status === "rejected" && (
              <div
                role="alert"
                className="panel-surface p-5 border-[#f5c2c7] bg-[#fdf0f1] flex items-start gap-3"
              >
                <XCircle
                  aria-hidden="true"
                  className="w-5 h-5 text-[#c53030] shrink-0 mt-0.5"
                />
                <div className="space-y-1 text-xs">
                  <div className="text-sm font-bold text-[#9b2c2c]">
                    Bukti Pembayaran Sebelumnya Ditolak
                  </div>
                  <p className="text-[#7f2323]">
                    Alasan:{" "}
                    <strong>
                      {latest.verification_note ||
                        "Bukti pembayaran tidak valid atau nominal tidak sesuai."}
                    </strong>
                  </p>
                  <p className="text-[#7f2323]">
                    Silakan pilih metode pembayaran dan unggah ulang bukti
                    pembayaran yang valid di bawah ini.
                  </p>
                </div>
              </div>
            )}

            {/* Payment Method & Proof Upload Form */}
            {canSubmitProof && (
              <form
                onSubmit={handleSubmitPayment}
                className="no-print panel-surface overflow-hidden"
              >
                <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-muted)]">
                  <h3 className="text-sm font-bold text-[var(--slate)]">
                    1. Pilih Metode Pembayaran
                  </h3>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    Lakukan pembayaran manual sesuai total tagihan, lalu unggah
                    bukti pembayaran untuk diverifikasi petugas.
                  </p>
                </div>

                <div className="p-5 sm:p-6 space-y-6">
                  {/* Method Selector Cards */}
                  <div className="grid sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setMethod("qris")}
                      className={`text-left rounded-[6px] border p-4 transition-colors cursor-pointer ${
                        method === "qris"
                          ? "border-[var(--teal)] bg-[var(--soft-teal-tint)]/60"
                          : "border-[var(--border-strong)] bg-white hover:bg-[var(--surface-muted)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 font-semibold text-sm text-[var(--slate)]">
                          <QrCode
                            aria-hidden="true"
                            className="w-4 h-4 text-[var(--teal)]"
                          />
                          <span>QRIS</span>
                        </div>
                        <span
                          className={`text-[11px] font-medium ${
                            hasQris
                              ? "text-[#175e5b]"
                              : "text-[var(--ink-secondary)]"
                          }`}
                        >
                          {hasQris ? "Tersedia" : "Belum diatur"}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] mt-1.5">
                        Pindai gambar QRIS resmi Hotel Yeoyu menggunakan e-wallet
                        atau mobile banking.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMethod("bank_transfer")}
                      className={`text-left rounded-[6px] border p-4 transition-colors cursor-pointer ${
                        method === "bank_transfer"
                          ? "border-[var(--teal)] bg-[var(--soft-teal-tint)]/60"
                          : "border-[var(--border-strong)] bg-white hover:bg-[var(--surface-muted)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 font-semibold text-sm text-[var(--slate)]">
                          <Building2
                            aria-hidden="true"
                            className="w-4 h-4 text-[var(--teal)]"
                          />
                          <span>Transfer Bank</span>
                        </div>
                        <span
                          className={`text-[11px] font-medium ${
                            bankAccounts.length > 0
                              ? "text-[#175e5b]"
                              : "text-[var(--ink-secondary)]"
                          }`}
                        >
                          {bankAccounts.length > 0
                            ? `${bankAccounts.length} rekening`
                            : "Belum diatur"}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] mt-1.5">
                        Transfer manual ke rekening bank resmi Hotel Yeoyu sesuai
                        total tagihan.
                      </p>
                    </button>
                  </div>

                  {/* Method Instructions Panel */}
                  {method === "qris" ? (
                    hasQris && data.qris ? (
                      <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] p-5 flex flex-col sm:flex-row items-center gap-6">
                        <div className="bg-white p-3 rounded-[6px] border border-[var(--border-strong)] shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={data.qris.qris_image_url!}
                            alt="QRIS resmi Hotel Yeoyu"
                            className="w-56 h-56 object-contain"
                          />
                        </div>
                        <div className="space-y-2.5 text-center sm:text-left">
                          <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--teal)]">
                            QRIS Resmi Hotel Yeoyu
                          </div>
                          {data.qris.qris_merchant_name && (
                            <div className="text-base font-bold text-[var(--slate)]">
                              {data.qris.qris_merchant_name}
                            </div>
                          )}
                          <div className="rounded-[6px] bg-white border border-[var(--border)] px-3.5 py-2.5 inline-block">
                            <div className="text-[11px] text-[var(--ink-secondary)]">
                              Total yang harus dibayar
                            </div>
                            <div className="font-mono-code text-lg font-bold text-[var(--slate)]">
                              {formatRupiah(data.reservation.total_price)}
                            </div>
                          </div>
                          {data.qris.qris_notes && (
                            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                              {data.qris.qris_notes}
                            </p>
                          )}
                          <p className="text-xs text-[var(--ink-secondary)]">
                            Setelah pembayaran berhasil, simpan tangkapan layar
                            bukti transaksi lalu unggah pada formulir di bawah.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-[6px] border border-[#f0d8a8] bg-[#fef6e7] px-4 py-3.5 text-xs text-[#8a580c]">
                        Gambar QRIS hotel belum dikonfigurasi oleh Admin.
                        Silakan pilih metode <strong>Transfer Bank</strong> atau
                        hubungi Front Desk Hotel Yeoyu.
                      </div>
                    )
                  ) : bankAccounts.length > 0 ? (
                    <div className="space-y-3">
                      <div className="text-xs font-semibold text-[var(--slate)]">
                        Pilih Rekening Tujuan Transfer Bank
                      </div>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {bankAccounts.map((acc) => {
                          const active = String(acc.id) === selectedBankId;
                          return (
                            <div
                              key={acc.id}
                              onClick={() => setSelectedBankId(String(acc.id))}
                              className={`rounded-[6px] border p-4 space-y-2 transition-colors cursor-pointer ${
                                active
                                  ? "border-[var(--teal)] bg-[var(--soft-teal-tint)]/50"
                                  : "border-[var(--border-strong)] bg-white hover:bg-[var(--surface-muted)]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-[var(--slate)]">
                                  {acc.bank_name}
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCopyAccount(acc);
                                  }}
                                  className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--slate)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                                >
                                  {copiedId === acc.id ? (
                                    <>
                                      <Check
                                        aria-hidden="true"
                                        className="w-3 h-3 text-[var(--teal)]"
                                      />
                                      <span>Tersalin</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy
                                        aria-hidden="true"
                                        className="w-3 h-3"
                                      />
                                      <span>Salin</span>
                                    </>
                                  )}
                                </button>
                              </div>
                              <div className="font-mono-code text-base font-bold text-[var(--slate)]">
                                {acc.account_number}
                              </div>
                              <div className="text-xs text-[var(--ink-secondary)]">
                                a.n.{" "}
                                <span className="font-medium text-[var(--ink-primary)]">
                                  {acc.account_holder}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {selectedBank && (
                        <div className="rounded-[6px] bg-[var(--surface-muted)] border border-[var(--border)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-[var(--ink-secondary)]">
                            Transfer ke <strong>{selectedBank.bank_name}</strong>{" "}
                            (<span className="font-mono-code">{selectedBank.account_number}</span>{" "}
                            a.n. {selectedBank.account_holder}) sejumlah:
                          </span>
                          <span className="font-mono-code text-sm font-bold text-[var(--slate)]">
                            {formatRupiah(data.reservation.total_price)}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-[6px] border border-[#f0d8a8] bg-[#fef6e7] px-4 py-3.5 text-xs text-[#8a580c]">
                      Rekening bank tujuan belum dikonfigurasi oleh Admin.
                      Silakan pilih metode <strong>QRIS</strong> atau hubungi
                      Front Desk Hotel Yeoyu.
                    </div>
                  )}

                  {/* Step 2: Upload Proof */}
                  <div className="pt-4 border-t border-[var(--border)] space-y-4">
                    <h3 className="text-sm font-bold text-[var(--slate)]">
                      2. Unggah Bukti Pembayaran
                    </h3>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="pay-payer-name"
                          className="block text-xs font-semibold text-[var(--slate)]"
                        >
                          Nama Pengirim / Pemilik Akun
                        </label>
                        <input
                          id="pay-payer-name"
                          type="text"
                          value={payerName}
                          onChange={(e) => setPayerName(e.target.value)}
                          placeholder="Nama di rekening / e-wallet pengirim"
                          className="field-input"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="pay-notes"
                          className="block text-xs font-semibold text-[var(--slate)]"
                        >
                          Catatan Tambahan (opsional)
                        </label>
                        <input
                          id="pay-notes"
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Misal: Transfer via BCA Mobile jam 10:15"
                          className="field-input"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="pay-proof-file"
                        className="block text-xs font-semibold text-[var(--slate)]"
                      >
                        File Bukti Pembayaran (JPG, PNG, WebP, atau PDF · maks. 4
                        MB)
                      </label>
                      <input
                        id="pay-proof-file"
                        type="file"
                        required
                        accept="image/png,image/jpeg,image/webp,application/pdf"
                        onChange={handleFileChange}
                        className="field-input file:mr-3 file:rounded-[4px] file:border-0 file:bg-[var(--soft-teal-tint)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#175e5b] hover:file:bg-[#d7eeec] cursor-pointer"
                      />
                      {proofPreview && (
                        <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] p-3 flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={proofPreview}
                            alt="Pratinjau bukti pembayaran"
                            className="w-20 h-20 object-cover rounded-[4px] border border-[var(--border-strong)]"
                          />
                          <div className="text-xs space-y-0.5 min-w-0">
                            <div className="font-semibold text-[var(--slate)] truncate">
                              {proofFile?.name}
                            </div>
                            <div className="text-[var(--ink-secondary)]">
                              Siap diunggah ke penyimpanan permanen
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={
                          submitting ||
                          (method === "qris" && !hasQris) ||
                          (method === "bank_transfer" &&
                            bankAccounts.length === 0)
                        }
                        className="btn-primary"
                      >
                        <Upload aria-hidden="true" className="w-4 h-4" />
                        <span>
                          {submitting
                            ? "Mengunggah & Mengirim..."
                            : "Kirim Bukti Pembayaran"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
