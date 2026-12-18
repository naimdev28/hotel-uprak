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
  MapPin,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Ticket,
  Upload,
  XCircle,
} from "lucide-react";
import {
  PaymentMethodBadge,
  PaymentStatusBadge,
  ReservationStatusBadge,
} from "./StatusBadge";
import { BookingStepper } from "./YeoyuBookingClient";
import {
  formatDateId,
  formatDateTimeId,
  formatRupiah,
  GATEWAY_CHANNEL_LABELS,
} from "@/lib/format";
import type {
  BankAccountRecord,
  GatewayChannel,
  PaymentMethod,
  PaymentRecord,
  PaymentSettingsRecord,
  ReservationStatus,
  RoomType,
} from "@/lib/types";

interface GatewayChannelOption {
  id: GatewayChannel;
  method: "qris" | "bank_transfer";
  label: string;
  shortLabel: string;
  bankName: string;
  description: string;
}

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
  checkinQrUrl?: string | null;
  paymentHistory: PaymentRecord[];
  qris: PaymentSettingsRecord | null;
  bankAccounts: BankAccountRecord[];
  gateway: {
    provider: string;
    configured: boolean;
    mode: string;
    merchantName: string;
    channels: GatewayChannelOption[];
  };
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

  // Online gateway state
  const [selectedGatewayTab, setSelectedGatewayTab] = useState<
    "qris" | "bank_transfer"
  >("qris");
  const [selectedBankChannel, setSelectedBankChannel] =
    useState<GatewayChannel>("bca");
  const [creatingCharge, setCreatingCharge] = useState(false);
  const [switchingMethod, setSwitchingMethod] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [recentBookingCode, setRecentBookingCode] = useState<string | null>(
    null
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem("yeoyu_recent_booking");
      if (saved) setRecentBookingCode(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  // Optional manual fallback toggle (only shown if Admin configured manual QRIS/bank)
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [manualMethod, setManualMethod] = useState<PaymentMethod>("qris");
  const [selectedManualBankId, setSelectedManualBankId] = useState<string>("");
  const [payerName, setPayerName] = useState("");
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);
  const [submittingGatewayProof, setSubmittingGatewayProof] = useState(false);

  const lookupBooking = useCallback(async (rawCode: string, silent = false) => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) {
      setError("Masukkan kode booking Anda (contoh: HTL-2026-1234).");
      return;
    }

    if (!silent) {
      setLoading(true);
      setError(null);
    }

    try {
      const res = await fetch(
        `/api/payments/lookup?booking_code=${encodeURIComponent(cleaned)}`,
        { cache: "no-store" }
      );
      const payload = await res.json();
      if (!res.ok) {
        setData(null);
        throw new Error(payload.error || "Kode booking tidak ditemukan.");
      }

      setData(payload);
      if (payload.reservation?.booking_code) {
        try {
          localStorage.setItem(
            "yeoyu_recent_booking",
            payload.reservation.booking_code
          );
          setRecentBookingCode(payload.reservation.booking_code);
        } catch {
          // ignore storage errors
        }
      }
      const banks: BankAccountRecord[] = payload.bankAccounts || [];
      if (banks.length > 0) {
        setSelectedManualBankId(String(banks[0].id));
        if (!payload.qris?.qris_image_url) {
          setManualMethod("bank_transfer");
        }
      }
      setPayerName((prev) => prev || payload.reservation?.guest_name || "");
    } catch (err: unknown) {
      if (!silent) {
        setError(
          err instanceof Error ? err.message : "Gagal memuat tagihan booking."
        );
      }
    } finally {
      if (!silent) setLoading(false);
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

  const latestPayment = data?.latestPayment || null;

  async function handleCopyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard error
    }
  }

  async function handleCreateGatewayPayment(channel: GatewayChannel) {
    if (!data) return;
    setCreatingCharge(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/payments/gateway/charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_code: data.reservation.booking_code,
          channel,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(
          payload.error || "Gagal membuat instruksi pembayaran."
        );
      }

      setSwitchingMethod(false);
      await lookupBooking(data.reservation.booking_code, true);
      setNotice(
        channel === "qris"
          ? "Kode QRIS resmi berhasil dibuat. Silakan pindai menggunakan aplikasi pembayaran Anda."
          : `Nomor Virtual Account ${GATEWAY_CHANNEL_LABELS[channel] || channel.toUpperCase()} berhasil dibuat.`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menghubungkan ke payment gateway."
      );
    } finally {
      setCreatingCharge(false);
    }
  }

  function handleManualFileChange(e: React.ChangeEvent<HTMLInputElement>) {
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

  async function handleSubmitGatewayProof(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !latestPayment) return;
    if (!proofFile) {
      setError("Bukti pembayaran wajib diunggah terlebih dahulu sebelum mengirim.");
      return;
    }

    setSubmittingGatewayProof(true);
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
          uploadJson.error || "Gagal mengunggah bukti pembayaran."
        );
      }

      const submitRes = await fetch("/api/payments/gateway/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payment_id: latestPayment.id,
          booking_code: data.reservation.booking_code,
          action: "submit_proof",
          payer_name: payerName.trim() || data.reservation.guest_name,
          proof_url: uploadJson.url,
          proof_pathname: uploadJson.pathname,
          proof_content_type: uploadJson.contentType,
          notes: notes.trim() || null,
        }),
      });
      const submitJson = await submitRes.json();
      if (!submitRes.ok) {
        throw new Error(
          submitJson.error || "Gagal menyimpan bukti pembayaran."
        );
      }

      setProofFile(null);
      if (proofPreview) {
        URL.revokeObjectURL(proofPreview);
        setProofPreview(null);
      }
      setNotes("");
      await lookupBooking(data.reservation.booking_code, true);
      setNotice(
        "Bukti pembayaran berhasil dikirim! Status kini Menunggu Verifikasi oleh Petugas Front Desk."
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal mengirim bukti pembayaran."
      );
    } finally {
      setSubmittingGatewayProof(false);
    }
  }

  async function handleSubmitManualProof(e: React.FormEvent) {
    e.preventDefault();
    if (!data || !proofFile) {
      setError("Pilih file bukti pembayaran terlebih dahulu.");
      return;
    }

    setSubmittingManual(true);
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
          uploadJson.error || "Gagal mengunggah bukti pembayaran."
        );
      }

      const payRes = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_code: data.reservation.booking_code,
          payment_method: manualMethod,
          bank_account_id:
            manualMethod === "bank_transfer"
              ? Number(selectedManualBankId)
              : null,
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
      setShowManualFallback(false);
      await lookupBooking(data.reservation.booking_code, true);
      setNotice(
        "Bukti pembayaran berhasil diunggah. Status kini Menunggu Verifikasi oleh Petugas Front Desk."
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses bukti bayar."
      );
    } finally {
      setSubmittingManual(false);
    }
  }

  const currentPaymentStatus = latestPayment?.status || "unpaid";
  const hasActiveGatewayInstruction =
    latestPayment?.status === "pending_payment" &&
    Boolean(latestPayment?.gateway_provider) &&
    !switchingMethod;

  const canChoosePaymentMethod =
    data &&
    data.reservation.status !== "cancelled" &&
    (currentPaymentStatus === "unpaid" ||
      currentPaymentStatus === "expired" ||
      currentPaymentStatus === "failed" ||
      currentPaymentStatus === "rejected" ||
      switchingMethod);

  const bankChannels = (data?.gateway.channels || []).filter(
    (c) => c.method === "bank_transfer"
  );
  const hasManualOption =
    Boolean(data?.qris?.qris_image_url) ||
    (data?.bankAccounts || []).length > 0;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[var(--ink-primary)] flex flex-col">
      {/* Top Yeoyu Brand Header */}
      <header className="no-print bg-[var(--slate)] text-white border-b border-[var(--slate-deep)]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="leading-none">
              <div className="font-brand text-[26px] text-white">Yeoyu</div>
              <div className="text-[9px] uppercase tracking-[0.2em] text-[var(--ink-on-slate-muted)] mt-0.5">
                Pembayaran Reservasi
              </div>
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--slate-border)] bg-[var(--slate-deep)] px-3 py-1.5 text-xs font-medium text-[#d5e3e4] hover:text-white hover:bg-[var(--slate-hover)] transition-colors"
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
        {data && (
          <BookingStepper
            currentStep={currentPaymentStatus === "paid" ? 4 : 3}
          />
        )}

        {/* Booking Lookup */}
        <section className="no-print panel-surface p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h1 className="font-brand text-3xl text-[var(--slate)] leading-tight">
                Pembayaran &amp; E-Voucher Hotel Yeoyu
              </h1>
              <p className="text-sm text-[var(--ink-secondary)]">
                Masukkan kode booking Anda untuk menyelesaikan pembayaran atau
                membuka E-Voucher Check-In yang siap ditunjukkan saat tiba di
                hotel.
              </p>
            </div>

            {recentBookingCode && !data && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[var(--soft-teal)] bg-[var(--soft-teal-tint)]/60 px-3.5 py-2.5 text-xs">
                <span className="text-[#175e5b]">
                  Pesanan terakhir di perangkat ini:{" "}
                  <strong className="font-mono-code">
                    {recentBookingCode}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCodeInput(recentBookingCode);
                    lookupBooking(recentBookingCode);
                  }}
                  className="font-semibold text-[var(--teal)] hover:underline cursor-pointer"
                >
                  Buka Pesanan / E-Voucher →
                </button>
              </div>
            )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSwitchingMethod(false);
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
            {/* Booking & Total Bill Summary */}
            <section className="panel-surface overflow-hidden">
              <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-mono-code text-xs font-semibold text-[var(--teal)]">
                    {data.reservation.booking_code}
                  </div>
                  <h2 className="text-base font-bold text-[var(--slate)]">
                    Rincian Pemesanan — {data.reservation.guest_name}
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
                    Total Pembayaran
                  </div>
                  <div className="font-mono-code text-2xl font-bold text-[var(--slate)] mt-1">
                    {formatRupiah(data.reservation.total_price)}
                  </div>
                  <div className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
                    Nominal terverifikasi otomatis oleh sistem
                  </div>
                </div>
              </div>
            </section>

            {/* STATE 1: PAID / LUNAS — E-VOUCHER & PANDUAN CHECK-IN HOTEL */}
            {latestPayment && latestPayment.status === "paid" && (
              <section className="panel-surface overflow-hidden border-[var(--soft-teal)]">
                {/* Arrival Readiness Banner */}
                <div className="bg-[var(--slate)] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      aria-hidden="true"
                      className="w-6 h-6 text-[var(--soft-teal)] shrink-0 mt-0.5"
                    />
                    <div className="space-y-1">
                      <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--soft-teal)] font-semibold">
                        {data.reservation.status === "checked_in"
                          ? "Sedang Menginap"
                          : data.reservation.status === "checked_out"
                          ? "Kunjungan Selesai"
                          : "Pesanan Selesai · Siap Check-In"}
                      </div>
                      <h3 className="font-brand text-2xl sm:text-3xl leading-tight text-white">
                        {data.reservation.status === "checked_in"
                          ? `Selamat Beristirahat di Kamar ${data.reservation.room_number}`
                          : data.reservation.status === "checked_out"
                          ? "Terima Kasih Telah Menginap di Hotel Yeoyu"
                          : "Pembayaran Lunas — Anda Siap Datang ke Hotel Yeoyu"}
                      </h3>
                    </div>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          "evoucher-link",
                          `${window.location.origin}/pembayaran/${encodeURIComponent(
                            data.reservation.booking_code
                          )}`
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--slate-border)] bg-[var(--slate-deep)] px-3 py-2 text-xs font-medium text-[#e6efef] hover:bg-[var(--slate-hover)] cursor-pointer"
                    >
                      {copiedKey === "evoucher-link" ? (
                        <>
                          <Check
                            aria-hidden="true"
                            className="w-3.5 h-3.5 text-[var(--soft-teal)]"
                          />
                          <span>Link Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="w-3.5 h-3.5" />
                          <span>Salin Link E-Voucher</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="btn-primary text-xs py-2"
                    >
                      <Printer aria-hidden="true" className="w-3.5 h-3.5" />
                      <span>Cetak / Simpan E-Voucher</span>
                    </button>
                  </div>
                </div>

                {/* E-Voucher Ticket Body */}
                <div className="p-6 bg-white grid md:grid-cols-12 gap-6 items-start">
                  {/* Left: Check-In Pass & Payment Proof Metadata */}
                  <div className="md:col-span-8 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-[var(--soft-teal)] bg-[var(--soft-teal-tint)]/55 px-4 py-3.5">
                      <div>
                        <div className="text-[11px] uppercase tracking-[0.08em] text-[#175e5b] font-semibold inline-flex items-center gap-1.5">
                          <Ticket aria-hidden="true" className="w-3.5 h-3.5" />
                          <span>Kode Check-In / Booking</span>
                        </div>
                        <div className="font-mono-code text-2xl font-bold text-[var(--slate)] mt-0.5">
                          {data.reservation.booking_code}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            "booking-code",
                            data.reservation.booking_code
                          )
                        }
                        className="no-print btn-secondary text-xs py-1.5 px-2.5"
                      >
                        {copiedKey === "booking-code" ? (
                          <>
                            <Check
                              aria-hidden="true"
                              className="w-3.5 h-3.5 text-[var(--teal)]"
                            />
                            <span>Tersalin</span>
                          </>
                        ) : (
                          <>
                            <Copy aria-hidden="true" className="w-3.5 h-3.5" />
                            <span>Salin Kode</span>
                          </>
                        )}
                      </button>
                    </div>

                    <dl className="grid sm:grid-cols-2 gap-4 text-xs">
                      <div>
                        <dt className="text-[var(--ink-secondary)]">
                          Nama Tamu
                        </dt>
                        <dd className="mt-0.5 font-semibold text-sm text-[var(--slate)]">
                          {data.reservation.guest_name}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--ink-secondary)]">
                          Kamar Dipesan
                        </dt>
                        <dd className="mt-0.5 font-semibold text-sm text-[var(--slate)]">
                          Kamar{" "}
                          <span className="font-mono-code">
                            {data.reservation.room_number}
                          </span>{" "}
                          ({data.reservation.room_type})
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--ink-secondary)]">
                          Check-In
                        </dt>
                        <dd className="mt-0.5 font-semibold text-[var(--slate)] tabular-nums">
                          {formatDateId(data.reservation.check_in_date)} · mulai
                          14:00 WIB
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--ink-secondary)]">
                          Check-Out
                        </dt>
                        <dd className="mt-0.5 font-semibold text-[var(--slate)] tabular-nums">
                          {formatDateId(data.reservation.check_out_date)} ·
                          maks. 12:00 WIB ({data.reservation.nights} malam)
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--ink-secondary)]">
                          ID Transaksi Pembayaran
                        </dt>
                        <dd className="mt-0.5 font-mono-code font-semibold text-[var(--slate)] break-all">
                          {latestPayment.gateway_transaction_id ||
                            latestPayment.gateway_order_id ||
                            `PAY-${latestPayment.id}`}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--ink-secondary)]">
                          Metode &amp; Status Pembayaran
                        </dt>
                        <dd className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <PaymentMethodBadge
                            method={latestPayment.payment_method}
                          />
                          {latestPayment.gateway_bank &&
                            latestPayment.gateway_bank !== "qris" && (
                              <span className="font-semibold text-[var(--slate)]">
                                {GATEWAY_CHANNEL_LABELS[
                                  latestPayment.gateway_bank
                                ] || latestPayment.bank_name_snapshot}
                              </span>
                            )}
                          <span className="font-semibold text-[#175e5b]">
                            · Lunas (
                            {formatDateTimeId(
                              latestPayment.paid_at || latestPayment.verified_at
                            )}
                            )
                          </span>
                        </dd>
                      </div>
                    </dl>

                    {/* What to do next — Clear 3-step arrival guide */}
                    <div className="pt-4 border-t border-[var(--border)] space-y-3">
                      <h4 className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--slate)]">
                        Apa yang Harus Dilakukan Selanjutnya?
                      </h4>
                      <ol className="space-y-2.5 text-xs text-[#4A5759]">
                        <li className="flex items-start gap-2.5">
                          <span className="font-mono-code text-[11px] font-bold text-[#175e5b] bg-[var(--soft-teal-tint)] border border-[var(--soft-teal)] rounded-full w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                            1
                          </span>
                          <span>
                            <strong>Simpan atau cetak E-Voucher ini</strong>{" "}
                            (atau catat kode booking{" "}
                            <span className="font-mono-code font-semibold text-[var(--slate)]">
                              {data.reservation.booking_code}
                            </span>
                            ). Anda bisa membuka halaman ini kapan saja melalui
                            menu <em>Cek Pesanan</em>.
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span className="font-mono-code text-[11px] font-bold text-[#175e5b] bg-[var(--soft-teal-tint)] border border-[var(--soft-teal)] rounded-full w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                            2
                          </span>
                          <span>
                            <strong>Datang langsung ke Hotel Yeoyu</strong> pada{" "}
                            <strong>
                              {formatDateId(data.reservation.check_in_date)}
                            </strong>{" "}
                            mulai pukul <strong>14:00 WIB</strong> di{" "}
                            <strong>Jl. Ketenangan No. 28, Pusat Kota</strong>{" "}
                            (Resepsionis buka 24 jam).
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <span className="font-mono-code text-[11px] font-bold text-[#175e5b] bg-[var(--soft-teal-tint)] border border-[var(--soft-teal)] rounded-full w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                            3
                          </span>
                          <span>
                            <strong>
                              Tunjukkan E-Voucher / Kode Booking &amp; KTP
                            </strong>{" "}
                            kepada Petugas Front Desk untuk langsung menerima
                            kunci{" "}
                            <strong>
                              Kamar {data.reservation.room_number}
                            </strong>{" "}
                            tanpa perlu membayar lagi.
                          </span>
                        </li>
                      </ol>
                    </div>
                  </div>

                  {/* Right: Check-In QR & Hotel Location */}
                  <div className="md:col-span-4 space-y-4 rounded-[6px] border border-[var(--border)] bg-[#FAF9F6] p-4 text-center">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--slate)]">
                      QR Check-In Front Desk
                    </div>
                    {data.checkinQrUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={data.checkinQrUrl}
                        alt={`QR Check-In ${data.reservation.booking_code}`}
                        className="w-40 h-40 mx-auto rounded-[4px] border border-[var(--border)] bg-white p-2 object-contain"
                      />
                    ) : null}
                    <div className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                      Tunjukkan QR ini atau sebutkan kode{" "}
                      <span className="font-mono-code font-semibold text-[var(--slate)]">
                        {data.reservation.booking_code}
                      </span>{" "}
                      saat tiba di lobi Hotel Yeoyu.
                    </div>

                    <div className="pt-3 border-t border-[var(--border)] text-left text-[11px] text-[#4A5759] space-y-1">
                      <div className="inline-flex items-center gap-1.5 font-semibold text-[var(--slate)]">
                        <MapPin
                          aria-hidden="true"
                          className="w-3.5 h-3.5 text-[var(--teal)]"
                        />
                        <span>Lokasi Hotel Yeoyu</span>
                      </div>
                      <p>Jl. Ketenangan No. 28, Pusat Kota</p>
                      <p className="font-mono-code text-[var(--ink-secondary)]">
                        Front Desk 24 Jam: +62 21 5500 2828
                      </p>
                    </div>

                    <Link
                      href="/"
                      className="no-print btn-secondary w-full text-xs py-1.5"
                    >
                      Kembali ke Beranda Hotel
                    </Link>
                  </div>
                </div>
              </section>
            )}

            {/* STATE 2: ACTIVE MIDTRANS GATEWAY INSTRUCTION (QRIS / VA) */}
            {hasActiveGatewayInstruction && latestPayment && (
              <section className="panel-surface overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--border)] bg-[#fffcf2] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Clock
                      aria-hidden="true"
                      className="w-4 h-4 text-[#d69e2e]"
                    />
                    <div>
                      <h3 className="text-sm font-bold text-[#8a580c]">
                        Menunggu Pembayaran —{" "}
                        {latestPayment.gateway_bank
                          ? GATEWAY_CHANNEL_LABELS[latestPayment.gateway_bank] ||
                            latestPayment.bank_name_snapshot
                          : "Online Payment"}
                      </h3>
                      {latestPayment.expires_at && (
                        <p className="text-xs text-[#6f4b10]">
                          Selesaikan pembayaran sebelum{" "}
                          <strong className="font-mono-code">
                            {formatDateTimeId(latestPayment.expires_at)}
                          </strong>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSwitchingMethod(true)}
                      className="btn-secondary text-xs py-1.5"
                    >
                      Ganti Metode
                    </button>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {latestPayment.payment_method === "qris" ? (
                    <div className="grid sm:grid-cols-12 gap-6 items-center">
                      <div className="sm:col-span-5 flex flex-col items-center justify-center rounded-[6px] border border-[var(--border-strong)] bg-white p-4">
                        {latestPayment.qr_code_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={latestPayment.qr_code_url}
                            alt={`QRIS pembayaran ${data.reservation.booking_code}`}
                            className="w-56 h-56 object-contain"
                          />
                        ) : (
                          <div className="py-10 text-xs text-[var(--ink-secondary)] text-center">
                            QR Code belum tersedia dari gateway.
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-7 space-y-4">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-[var(--teal)]">
                            Pindai QRIS Resmi ({data.gateway.merchantName})
                          </div>
                          <div className="font-mono-code text-2xl font-bold text-[var(--slate)]">
                            {formatRupiah(latestPayment.amount)}
                          </div>
                          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                            Buka aplikasi e-wallet (GoPay, OVO, DANA, ShopeePay)
                            atau mobile banking berlogo QRIS, lalu pindai kode di
                            samping. Setelah membayar,{" "}
                            <strong>wajib unggah bukti pembayaran</strong> pada
                            formulir di bawah untuk diverifikasi Petugas.
                          </p>
                        </div>

                        <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-xs">
                          <div className="py-2 flex justify-between gap-3">
                            <dt className="text-[var(--ink-secondary)]">
                              ID Transaksi
                            </dt>
                            <dd className="font-mono-code font-medium text-[var(--slate)] break-all text-right">
                              {latestPayment.gateway_transaction_id ||
                                latestPayment.gateway_order_id}
                            </dd>
                          </div>
                          <div className="py-2 flex justify-between gap-3">
                            <dt className="text-[var(--ink-secondary)]">
                              Order ID
                            </dt>
                            <dd className="font-mono-code font-medium text-[var(--slate)] text-right">
                              {latestPayment.gateway_order_id}
                            </dd>
                          </div>
                        </dl>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="grid sm:grid-cols-2 gap-4">
                        {latestPayment.biller_code && (
                          <div className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-muted)] p-4 space-y-1.5">
                            <div className="text-xs text-[var(--ink-secondary)]">
                              Kode Perusahaan (Biller Code Mandiri)
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono-code text-xl font-bold text-[var(--slate)]">
                                {latestPayment.biller_code}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    "biller",
                                    latestPayment.biller_code || ""
                                  )
                                }
                                className="btn-secondary text-xs py-1 px-2.5"
                              >
                                {copiedKey === "biller" ? (
                                  <>
                                    <Check
                                      aria-hidden="true"
                                      className="w-3.5 h-3.5 text-[var(--teal)]"
                                    />
                                    <span>Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy
                                      aria-hidden="true"
                                      className="w-3.5 h-3.5"
                                    />
                                    <span>Salin</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        )}

                        <div
                          className={`rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-muted)] p-4 space-y-1.5 ${
                            latestPayment.biller_code ? "" : "sm:col-span-2"
                          }`}
                        >
                          <div className="text-xs text-[var(--ink-secondary)]">
                            {latestPayment.biller_code
                              ? "Kode Bayar (Bill Key)"
                              : `Nomor Virtual Account (${latestPayment.bank_name_snapshot || "Bank"})`}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-code text-xl sm:text-2xl font-bold text-[var(--slate)] tracking-wide break-all">
                              {latestPayment.va_number || "-"}
                            </span>
                            {latestPayment.va_number && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(
                                    "va",
                                    latestPayment.va_number || ""
                                  )
                                }
                                className="btn-secondary text-xs py-1 px-2.5 shrink-0"
                              >
                                {copiedKey === "va" ? (
                                  <>
                                    <Check
                                      aria-hidden="true"
                                      className="w-3.5 h-3.5 text-[var(--teal)]"
                                    />
                                    <span>Tersalin</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy
                                      aria-hidden="true"
                                      className="w-3.5 h-3.5"
                                    />
                                    <span>Salin</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-xs">
                        <div className="py-2.5 flex justify-between gap-4">
                          <dt className="text-[var(--ink-secondary)]">
                            Nama Penerima
                          </dt>
                          <dd className="font-semibold text-[var(--slate)]">
                            {latestPayment.account_holder_snapshot ||
                              data.gateway.merchantName}
                          </dd>
                        </div>
                        <div className="py-2.5 flex justify-between gap-4">
                          <dt className="text-[var(--ink-secondary)]">
                            Nominal Transfer Tepat
                          </dt>
                          <dd className="flex items-center gap-2">
                            <span className="font-mono-code font-bold text-sm text-[var(--slate)]">
                              {formatRupiah(latestPayment.amount)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  "amount",
                                  String(latestPayment.amount)
                                )
                              }
                              className="text-[11px] font-semibold text-[var(--teal)] hover:underline cursor-pointer"
                            >
                              {copiedKey === "amount" ? "Tersalin" : "Salin"}
                            </button>
                          </dd>
                        </div>
                        <div className="py-2.5 flex justify-between gap-4">
                          <dt className="text-[var(--ink-secondary)]">
                            ID Transaksi
                          </dt>
                          <dd className="font-mono-code text-[var(--slate)] break-all text-right">
                            {latestPayment.gateway_transaction_id ||
                              latestPayment.gateway_order_id}
                          </dd>
                        </div>
                      </dl>

                      <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                        Transfer tepat sesuai nominal melalui m-Banking,
                        Internet Banking, atau ATM ke nomor Virtual Account di
                        atas, lalu <strong>wajib unggah bukti transfer</strong>{" "}
                        pada formulir di bawah agar diverifikasi oleh Petugas
                        Front Desk.
                      </p>
                    </div>
                  )}

                  {/* MANDATORY PAYMENT PROOF UPLOAD FORM */}
                  <form
                    onSubmit={handleSubmitGatewayProof}
                    className="pt-5 border-t border-[var(--border)] space-y-4"
                  >
                    <div className="space-y-1">
                      <h4 className="text-sm font-bold text-[var(--slate)] flex items-center gap-2">
                        <Upload
                          aria-hidden="true"
                          className="w-4 h-4 text-[var(--teal)]"
                        />
                        <span>
                          Unggah Bukti Pembayaran{" "}
                          <span className="text-[#c53030]">*</span>
                        </span>
                      </h4>
                      <p className="text-xs text-[var(--ink-secondary)]">
                        Setelah melakukan pembayaran lewat QRIS atau transfer
                        bank di atas, unggah screenshot/foto struk pembayaran
                        agar Petugas dapat memverifikasi dan menerbitkan
                        E-Voucher Check-In Anda.
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="gw-payer-name"
                          className="block text-xs font-semibold text-[var(--slate)]"
                        >
                          Nama Pengirim / Pemilik Rekening{" "}
                          <span className="text-[#c53030]">*</span>
                        </label>
                        <input
                          id="gw-payer-name"
                          type="text"
                          required
                          value={payerName}
                          onChange={(e) => setPayerName(e.target.value)}
                          placeholder="Nama sesuai akun e-wallet / rekening"
                          className="field-input"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="gw-proof-file"
                          className="block text-xs font-semibold text-[var(--slate)]"
                        >
                          File Bukti Pembayaran (PNG/JPG/WEBP/PDF, maks. 4 MB){" "}
                          <span className="text-[#c53030]">*</span>
                        </label>
                        <input
                          id="gw-proof-file"
                          type="file"
                          required
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          onChange={handleManualFileChange}
                          className="field-input py-1.5 text-xs file:mr-3 file:rounded-[4px] file:border-0 file:bg-[var(--soft-teal-tint)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#175e5b] hover:file:bg-[#d7eeec] cursor-pointer"
                        />
                      </div>
                    </div>

                    {proofPreview && (
                      <div className="rounded-[6px] border border-[var(--border)] bg-[#FAF9F6] p-3 flex items-center gap-4">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={proofPreview}
                          alt="Pratinjau bukti pembayaran"
                          className="w-24 h-24 rounded-[4px] object-cover border border-[var(--border)] bg-white shrink-0"
                        />
                        <div className="min-w-0 text-xs space-y-1">
                          <div className="font-semibold text-[var(--slate)] truncate">
                            {proofFile?.name}
                          </div>
                          <div className="text-[var(--ink-secondary)]">
                            Bukti siap dikirim untuk diverifikasi Petugas.
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label
                        htmlFor="gw-proof-notes"
                        className="block text-xs font-semibold text-[var(--slate)]"
                      >
                        Catatan Tambahan (opsional)
                      </label>
                      <input
                        id="gw-proof-notes"
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Misal: transfer via m-BCA pukul 08:15"
                        className="field-input"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <div className="flex items-center gap-2 text-[11px] text-[var(--ink-secondary)]">
                        <ShieldCheck
                          aria-hidden="true"
                          className="w-3.5 h-3.5 text-[var(--teal)] shrink-0"
                        />
                        <span>
                          Bukti pembayaran tersimpan permanen &amp; diperiksa
                          oleh Petugas Front Desk.
                        </span>
                      </div>

                      <button
                        type="submit"
                        disabled={submittingGatewayProof || !proofFile}
                        className="btn-primary text-xs py-2.5 px-5 shrink-0"
                      >
                        <Upload aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>
                          {submittingGatewayProof
                            ? "Mengunggah Bukti..."
                            : "Kirim Bukti Pembayaran"}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              </section>
            )}

            {/* STATE 3: PROOF UPLOADED — PENDING VERIFICATION BY PETUGAS */}
            {latestPayment &&
              latestPayment.status === "pending_verification" && (
                <section className="panel-surface p-5 sm:p-6 space-y-4 border-[#f0d8a8] bg-[#fffcf2]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Clock
                        aria-hidden="true"
                        className="w-5 h-5 text-[#d69e2e] shrink-0 mt-0.5"
                      />
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-[#8a580c]">
                          Menunggu Verifikasi Petugas
                        </h3>
                        <p className="text-xs text-[#6f4b10] leading-relaxed max-w-xl">
                          Bukti pembayaran Anda sudah diterima dan sedang
                          diperiksa oleh Petugas Front Desk. Setelah diverifikasi{" "}
                          <strong>Lunas</strong>, status pesanan otomatis berubah
                          dan <strong>E-Voucher Check-In</strong> langsung muncul
                          di halaman ini.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() =>
                        lookupBooking(data.reservation.booking_code)
                      }
                      className="btn-secondary text-xs py-1.5 shrink-0"
                    >
                      <RefreshCw aria-hidden="true" className="w-3.5 h-3.5" />
                      <span>Cek Status Verifikasi</span>
                    </button>
                  </div>

                  {latestPayment.proof_url && (
                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#f0d8a8]/70">
                      {latestPayment.proof_content_type?.startsWith(
                        "image/"
                      ) && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={latestPayment.proof_url}
                          alt={`Bukti bayar ${data.reservation.booking_code}`}
                          className="w-20 h-20 rounded-[4px] object-cover border border-[#e5d5b5] bg-white shrink-0"
                        />
                      )}
                      <div className="space-y-1.5 text-xs">
                        {latestPayment.payer_name && (
                          <div className="text-[#6f4b10]">
                            Pengirim:{" "}
                            <strong className="text-[var(--slate)]">
                              {latestPayment.payer_name}
                            </strong>
                          </div>
                        )}
                        <a
                          href={latestPayment.proof_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary text-xs py-1.5"
                        >
                          <span>Lihat Bukti Terunggah</span>
                          <ExternalLink
                            aria-hidden="true"
                            className="w-3.5 h-3.5"
                          />
                        </a>
                      </div>
                    </div>
                  )}
                </section>
              )}

            {/* EXPIRED / FAILED / REJECTED NOTICE */}
            {latestPayment &&
              (latestPayment.status === "expired" ||
                latestPayment.status === "failed" ||
                latestPayment.status === "rejected") && (
                <div
                  role="alert"
                  className="panel-surface p-4 border-[#f5c2c7] bg-[#fdf0f1] flex items-start gap-3 text-xs text-[#9b2c2c]"
                >
                  <XCircle
                    aria-hidden="true"
                    className="w-4 h-4 shrink-0 mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <div className="font-semibold">
                      {latestPayment.status === "expired"
                        ? "Transaksi sebelumnya telah Kedaluwarsa."
                        : latestPayment.status === "failed"
                        ? "Transaksi sebelumnya Gagal diproses."
                        : "Bukti pembayaran sebelumnya Ditolak."}
                    </div>
                    {latestPayment.verification_note && (
                      <p>Alasan: {latestPayment.verification_note}</p>
                    )}
                    <p>
                      Silakan pilih metode pembayaran di bawah ini untuk membuat
                      transaksi baru.
                    </p>
                  </div>
                </div>
              )}

            {/* CANCELLED BOOKING */}
            {data.reservation.status === "cancelled" && (
              <div className="panel-surface p-5 text-sm text-[var(--ink-secondary)]">
                Reservasi ini telah dibatalkan sehingga tidak memerlukan
                pembayaran.
              </div>
            )}

            {/* STATE 4: CHOOSE PAYMENT METHOD (ONLINE GATEWAY FIRST) */}
            {canChoosePaymentMethod && (
              <section className="no-print panel-surface overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--slate)]">
                      Pilih Metode Pembayaran
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                      Pilih QRIS atau Virtual Account Bank (BCA, BRI, BNI,
                      Mandiri, Permata, CIMB Niaga) untuk melanjutkan pembayaran
                      simulasi.
                    </p>
                  </div>
                  {switchingMethod && (
                    <button
                      type="button"
                      onClick={() => setSwitchingMethod(false)}
                      className="text-xs font-semibold text-[var(--teal)] hover:underline cursor-pointer"
                    >
                      Batal ganti metode
                    </button>
                  )}
                </div>

                <div className="p-5 sm:p-6 space-y-6">
                  {!data.gateway.configured ? (
                    <div className="rounded-[6px] border border-[#f0d8a8] bg-[#fef6e7] p-4 space-y-2 text-xs text-[#8a580c]">
                      <div className="font-bold text-sm">
                        Payment Gateway Midtrans Belum Dikonfigurasi
                      </div>
                      <p className="leading-relaxed">
                        Kunci API Midtrans (<code>MIDTRANS_SERVER_KEY</code>)
                        belum diisi pada Environment Variables server Vercel.
                        Demi keamanan, sistem tidak membuat QRIS atau nomor
                        Virtual Account palsu.
                      </p>
                      <p className="leading-relaxed">
                        Setelah Admin mengisi <code>MIDTRANS_SERVER_KEY</code>{" "}
                        di Vercel, QRIS dan Virtual Account BCA, BRI, BNI,
                        Mandiri, Permata, serta CIMB Niaga akan langsung aktif
                        secara otomatis di halaman ini.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Primary Category Selector: QRIS vs Transfer Bank VA */}
                      <div className="grid sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedGatewayTab("qris")}
                          className={`text-left rounded-[6px] border p-4 transition-colors cursor-pointer ${
                            selectedGatewayTab === "qris"
                              ? "border-[var(--teal)] bg-[var(--soft-teal-tint)]/60"
                              : "border-[var(--border-strong)] bg-white hover:bg-[var(--surface-muted)]"
                          }`}
                        >
                          <div className="inline-flex items-center gap-2 font-semibold text-sm text-[var(--slate)]">
                            <QrCode
                              aria-hidden="true"
                              className="w-4 h-4 text-[var(--teal)]"
                            />
                            <span>QRIS (Otomatis)</span>
                          </div>
                          <p className="text-xs text-[var(--ink-secondary)] mt-1.5">
                            Scan QR Code resmi dengan nominal tepat dari semua
                            e-wallet &amp; m-Banking Indonesia.
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedGatewayTab("bank_transfer")}
                          className={`text-left rounded-[6px] border p-4 transition-colors cursor-pointer ${
                            selectedGatewayTab === "bank_transfer"
                              ? "border-[var(--teal)] bg-[var(--soft-teal-tint)]/60"
                              : "border-[var(--border-strong)] bg-white hover:bg-[var(--surface-muted)]"
                          }`}
                        >
                          <div className="inline-flex items-center gap-2 font-semibold text-sm text-[var(--slate)]">
                            <Building2
                              aria-hidden="true"
                              className="w-4 h-4 text-[var(--teal)]"
                            />
                            <span>Transfer Bank (Virtual Account)</span>
                          </div>
                          <p className="text-xs text-[var(--ink-secondary)] mt-1.5">
                            Pilih BCA, BRI, BNI, Mandiri, Permata, atau CIMB
                            Niaga dengan konfirmasi otomatis.
                          </p>
                        </button>
                      </div>

                      {selectedGatewayTab === "qris" ? (
                        <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1">
                            <div className="text-sm font-bold text-[var(--slate)]">
                              Bayar via QRIS —{" "}
                              <span className="font-mono-code">
                                {formatRupiah(data.reservation.total_price)}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--ink-secondary)]">
                              Kode QR berlaku 30 menit dan otomatis terverifikasi
                              setelah Anda menyelesaikan pemindaian.
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={creatingCharge}
                            onClick={() => handleCreateGatewayPayment("qris")}
                            className="btn-primary shrink-0"
                          >
                            <QrCode aria-hidden="true" className="w-4 h-4" />
                            <span>
                              {creatingCharge
                                ? "Membuat QRIS..."
                                : "Tampilkan QRIS"}
                            </span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="text-xs font-semibold text-[var(--slate)]">
                            Pilih Bank Virtual Account
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {bankChannels.map((ch) => {
                              const active = selectedBankChannel === ch.id;
                              return (
                                <button
                                  key={ch.id}
                                  type="button"
                                  onClick={() => setSelectedBankChannel(ch.id)}
                                  className={`text-left rounded-[6px] border p-3.5 transition-colors cursor-pointer ${
                                    active
                                      ? "border-[var(--teal)] bg-[var(--soft-teal-tint)]/60"
                                      : "border-[var(--border-strong)] bg-white hover:bg-[var(--surface-muted)]"
                                  }`}
                                >
                                  <div className="text-sm font-bold text-[var(--slate)]">
                                    {ch.shortLabel}
                                  </div>
                                  <div className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
                                    {ch.id === "mandiri"
                                      ? "Bill Payment"
                                      : "Virtual Account"}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          <div className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="text-xs text-[var(--ink-secondary)] space-y-0.5">
                              <div className="font-semibold text-[var(--slate)]">
                                {GATEWAY_CHANNEL_LABELS[selectedBankChannel]} —{" "}
                                <span className="font-mono-code">
                                  {formatRupiah(data.reservation.total_price)}
                                </span>
                              </div>
                              <div>
                                Nomor Virtual Account simulasi akan dibuat
                                otomatis sesuai bank pilihan Anda.
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={creatingCharge}
                              onClick={() =>
                                handleCreateGatewayPayment(selectedBankChannel)
                              }
                              className="btn-primary shrink-0"
                            >
                              <span>
                                {creatingCharge
                                  ? "Membuat VA..."
                                  : "Buat Nomor Virtual Account"}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* Optional Manual Payment Fallback (if Admin configured manual QRIS/Bank) */}
                  {hasManualOption && (
                    <div className="pt-4 border-t border-[var(--border)] space-y-4">
                      <button
                        type="button"
                        onClick={() => setShowManualFallback((prev) => !prev)}
                        className="text-xs font-semibold text-[var(--teal)] hover:underline cursor-pointer"
                      >
                        {showManualFallback
                          ? "Sembunyikan opsi unggah bukti manual"
                          : "Ingin mengunggah bukti transfer manual yang diverifikasi petugas? →"}
                      </button>

                      {showManualFallback && (
                        <form
                          onSubmit={handleSubmitManualProof}
                          className="rounded-[6px] border border-[var(--border)] bg-[var(--surface-muted)] p-5 space-y-4"
                        >
                          <div className="grid sm:grid-cols-2 gap-3">
                            {data.qris?.qris_image_url && (
                              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--slate)] cursor-pointer">
                                <input
                                  type="radio"
                                  name="manualMethod"
                                  checked={manualMethod === "qris"}
                                  onChange={() => setManualMethod("qris")}
                                  className="accent-[var(--teal)]"
                                />
                                <span>QRIS Hotel (Manual)</span>
                              </label>
                            )}
                            {data.bankAccounts.length > 0 && (
                              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--slate)] cursor-pointer">
                                <input
                                  type="radio"
                                  name="manualMethod"
                                  checked={manualMethod === "bank_transfer"}
                                  onChange={() =>
                                    setManualMethod("bank_transfer")
                                  }
                                  className="accent-[var(--teal)]"
                                />
                                <span>Rekening Bank Hotel (Manual)</span>
                              </label>
                            )}
                          </div>

                          {manualMethod === "qris" &&
                            data.qris?.qris_image_url && (
                              <div className="flex items-center gap-4 bg-white p-3 rounded-[6px] border border-[var(--border)]">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={data.qris.qris_image_url}
                                  alt="QRIS Manual Hotel Yeoyu"
                                  className="w-32 h-32 object-contain"
                                />
                                <div className="text-xs space-y-1">
                                  <div className="font-bold text-[var(--slate)]">
                                    {data.qris.qris_merchant_name ||
                                      "Hotel Yeoyu"}
                                  </div>
                                  <div className="font-mono-code font-bold text-[var(--teal)]">
                                    {formatRupiah(data.reservation.total_price)}
                                  </div>
                                </div>
                              </div>
                            )}

                          {manualMethod === "bank_transfer" &&
                            data.bankAccounts.length > 0 && (
                              <select
                                value={selectedManualBankId}
                                onChange={(e) =>
                                  setSelectedManualBankId(e.target.value)
                                }
                                className="field-input bg-white"
                              >
                                {data.bankAccounts.map((acc) => (
                                  <option key={acc.id} value={acc.id}>
                                    {acc.bank_name} — {acc.account_number} (a.n.{" "}
                                    {acc.account_holder})
                                  </option>
                                ))}
                              </select>
                            )}

                          <div className="grid sm:grid-cols-2 gap-3">
                            <input
                              type="text"
                              value={payerName}
                              onChange={(e) => setPayerName(e.target.value)}
                              placeholder="Nama pengirim"
                              className="field-input bg-white"
                            />
                            <input
                              type="text"
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              placeholder="Catatan (opsional)"
                              className="field-input bg-white"
                            />
                          </div>

                          <div className="space-y-2">
                            <input
                              type="file"
                              required
                              accept="image/png,image/jpeg,image/webp,application/pdf"
                              onChange={handleManualFileChange}
                              className="field-input bg-white file:mr-3 file:rounded-[4px] file:border-0 file:bg-[var(--soft-teal-tint)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#175e5b] cursor-pointer"
                            />
                            {proofPreview && (
                              <div className="flex items-center gap-3">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={proofPreview}
                                  alt="Pratinjau bukti"
                                  className="w-16 h-16 rounded object-cover border border-[var(--border)]"
                                />
                                <span className="text-xs text-[var(--ink-secondary)]">
                                  {proofFile?.name}
                                </span>
                              </div>
                            )}
                            {proofFile &&
                              proofFile.type === "application/pdf" && (
                                <div className="inline-flex items-center gap-1.5 text-xs text-[var(--slate)]">
                                  <FileText
                                    aria-hidden="true"
                                    className="w-3.5 h-3.5 text-[var(--teal)]"
                                  />
                                  <span>{proofFile.name}</span>
                                </div>
                              )}
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="submit"
                              disabled={submittingManual}
                              className="btn-primary text-xs"
                            >
                              <Upload aria-hidden="true" className="w-3.5 h-3.5" />
                              <span>
                                {submittingManual
                                  ? "Mengunggah..."
                                  : "Kirim Bukti Manual"}
                              </span>
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
