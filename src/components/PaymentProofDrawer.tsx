"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { PaymentMethodBadge, PaymentStatusBadge } from "./StatusBadge";
import {
  formatDateId,
  formatDateTimeId,
  formatRupiah,
  GATEWAY_CHANNEL_LABELS,
} from "@/lib/format";
import type { PaymentRecord } from "@/lib/types";

export function PaymentProofDrawer({
  payment,
  canVerify,
  onClose,
  onVerified,
}: {
  payment: PaymentRecord | null;
  canVerify: boolean;
  onClose: () => void;
  onVerified: (message: string) => Promise<void> | void;
}) {
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState<"paid" | "rejected" | null>(
    null
  );
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setNote(payment?.verification_note || "");
    setError(null);
    setSubmitting(null);
  }, [payment?.id, payment?.verification_note]);

  useEffect(() => {
    if (!payment) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [payment, onClose]);

  if (!payment) return null;

  const isGateway = Boolean(payment.gateway_provider);
  const isPdf = Boolean(
    payment.proof_url &&
      (payment.proof_content_type === "application/pdf" ||
        payment.proof_url.toLowerCase().includes(".pdf"))
  );

  async function handleGatewayAction(action: "pay" | "expire" | "fail") {
    if (!payment) return;
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/gateway/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payment_id: payment.id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memperbarui status transaksi.");
      }
      const label =
        action === "pay"
          ? "Berhasil / Lunas"
          : action === "expire"
          ? "Kedaluwarsa"
          : "Gagal";
      await onVerified(
        `Status transaksi ${payment.gateway_transaction_id || payment.booking_code} diperbarui menjadi ${label}.`
      );
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memperbarui status transaksi."
      );
    } finally {
      setSyncing(false);
    }
  }

  async function handleAction(nextStatus: "paid" | "rejected") {
    if (!payment) return;
    if (nextStatus === "rejected" && !note.trim()) {
      setError(
        "Isi catatan alasan penolakan terlebih dahulu agar tamu dapat memperbaikinya."
      );
      return;
    }

    setSubmitting(nextStatus);
    setError(null);

    try {
      const res = await fetch(`/api/payments/${payment.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          verification_note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal memverifikasi pembayaran.");
      }

      const msg =
        nextStatus === "paid"
          ? `Pembayaran booking ${payment.booking_code} dinyatakan Lunas.`
          : `Pembayaran booking ${payment.booking_code} ditandai Ditolak.`;
      await onVerified(msg);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memverifikasi pembayaran."
      );
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detail pembayaran ${payment.booking_code}`}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        className="fixed inset-0 bg-[#1e2f33]/45"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-lg bg-white h-full overflow-y-auto border-l border-[var(--border)] p-6 flex flex-col justify-between shadow-2xl">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <div className="font-mono-code text-xs text-[var(--teal)] font-semibold">
                {payment.booking_code}
              </div>
              <h2 className="text-lg font-bold text-[var(--slate)] mt-0.5">
                Pemeriksaan Bukti Pembayaran
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup panel pemeriksaan"
              className="p-1.5 rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
            >
              <X aria-hidden="true" className="w-4 h-4" />
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="animate-panel-in flex items-start gap-2 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-3.5 py-2.5 text-xs text-[#9b2c2c]"
            >
              <AlertCircle
                aria-hidden="true"
                className="w-4 h-4 shrink-0 mt-0.5"
              />
              <span>{error}</span>
            </div>
          )}

          {/* Status & Method */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PaymentStatusBadge status={payment.status} />
              <PaymentMethodBadge method={payment.payment_method} />
            </div>
            <span className="font-mono-code text-xs text-[var(--ink-secondary)]">
              Dikirim {formatDateTimeId(payment.created_at)}
            </span>
          </div>

          {/* Proof Viewer or Gateway Transaction Details */}
          {isGateway ? (
            <div className="rounded-[6px] border border-[var(--soft-teal)] bg-[var(--soft-teal-tint)]/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#175e5b]">
                  <ShieldCheck aria-hidden="true" className="w-4 h-4" />
                  <span>Transaksi Pembayaran Online (Simulasi)</span>
                </div>
                {payment.gateway_raw_status && (
                  <span className="font-mono-code text-[11px] uppercase text-[#175e5b]">
                    {payment.gateway_raw_status}
                  </span>
                )}
              </div>

              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--ink-secondary)]">ID Transaksi</dt>
                  <dd className="font-mono-code font-semibold text-[var(--slate)] break-all text-right">
                    {payment.gateway_transaction_id || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--ink-secondary)]">Order ID</dt>
                  <dd className="font-mono-code text-[var(--slate)] break-all text-right">
                    {payment.gateway_order_id || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[var(--ink-secondary)]">Kanal</dt>
                  <dd className="font-semibold text-[var(--slate)] text-right">
                    {payment.gateway_bank
                      ? GATEWAY_CHANNEL_LABELS[payment.gateway_bank] ||
                        payment.gateway_bank
                      : payment.bank_name_snapshot || "-"}
                  </dd>
                </div>
                {payment.va_number && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--ink-secondary)]">
                      {payment.biller_code ? "Biller / Bill Key" : "Virtual Account"}
                    </dt>
                    <dd className="font-mono-code font-semibold text-[var(--slate)] text-right">
                      {payment.biller_code ? `${payment.biller_code} / ` : ""}
                      {payment.va_number}
                    </dd>
                  </div>
                )}
                {payment.expires_at && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--ink-secondary)]">Batas Waktu</dt>
                    <dd className="font-mono-code text-right">
                      {formatDateTimeId(payment.expires_at)}
                    </dd>
                  </div>
                )}
                {payment.paid_at && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-[var(--ink-secondary)]">Waktu Lunas</dt>
                    <dd className="font-mono-code font-semibold text-[#175e5b] text-right">
                      {formatDateTimeId(payment.paid_at)}
                    </dd>
                  </div>
                )}
              </dl>

              {payment.qr_code_url && (
                <div className="pt-2 flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={payment.qr_code_url}
                    alt={`QRIS ${payment.booking_code}`}
                    className="w-40 h-40 object-contain bg-white p-2 rounded-[4px] border border-[var(--border)]"
                  />
                </div>
              )}

              <p className="text-[11px] text-[#264c4a]">
                Transaksi dibuat dalam Mode Simulasi Pembayaran (proyek
                sekolah). Anda dapat menguji perubahan status Lunas, Kedaluwarsa,
                atau Gagal dari tombol di bawah.
              </p>
            </div>
          ) : payment.proof_url ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--slate)]">
                  Bukti Pembayaran (Penyimpanan Permanen)
                </span>
                <a
                  href={payment.proof_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal)] hover:underline"
                >
                  <span>Buka Ukuran Penuh</span>
                  <ExternalLink aria-hidden="true" className="w-3 h-3" />
                </a>
              </div>
              <div className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 flex items-center justify-center min-h-48">
                {isPdf ? (
                  <div className="text-center space-y-2 py-6">
                    <FileText
                      aria-hidden="true"
                      className="w-10 h-10 text-[var(--teal)] mx-auto"
                    />
                    <p className="text-xs font-medium text-[var(--slate)]">
                      Dokumen Bukti Pembayaran (PDF)
                    </p>
                    <a
                      href={payment.proof_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary text-xs py-1.5"
                    >
                      <ExternalLink aria-hidden="true" className="w-3.5 h-3.5" />
                      <span>Buka Dokumen PDF</span>
                    </a>
                  </div>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={payment.proof_url}
                    alt={`Bukti pembayaran ${payment.booking_code}`}
                    className="max-h-80 w-auto rounded-[4px] object-contain"
                  />
                )}
              </div>
            </div>
          ) : null}

          {/* Booking & Payment Metadata */}
          <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-sm">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--ink-secondary)]">Total Tagihan</dt>
              <dd className="font-mono-code font-bold text-[var(--slate)] text-right">
                {formatRupiah(payment.amount)}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--ink-secondary)]">Nama Tamu</dt>
              <dd className="font-semibold text-[var(--slate)] text-right">
                {payment.guest_name}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--ink-secondary)]">Kamar &amp; Jadwal</dt>
              <dd className="text-right text-xs tabular-nums">
                <div className="font-semibold text-[var(--slate)]">
                  Kamar {payment.room_number} ({payment.room_type})
                </div>
                <div className="text-[var(--ink-secondary)]">
                  {formatDateId(payment.check_in_date)} –{" "}
                  {formatDateId(payment.check_out_date)} ({payment.nights} mlm)
                </div>
              </dd>
            </div>
            {payment.payment_method === "bank_transfer" && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--ink-secondary)]">Rekening Tujuan</dt>
                <dd className="text-right text-xs">
                  <div className="font-semibold text-[var(--slate)]">
                    {payment.bank_name_snapshot || "-"}
                  </div>
                  <div className="font-mono-code text-[var(--ink-primary)]">
                    {payment.account_number_snapshot || "-"}
                  </div>
                  <div className="text-[var(--ink-secondary)]">
                    a.n. {payment.account_holder_snapshot || "-"}
                  </div>
                </dd>
              </div>
            )}
            {payment.payer_name && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--ink-secondary)]">Nama Pengirim</dt>
                <dd className="font-medium text-right">{payment.payer_name}</dd>
              </div>
            )}
            {payment.notes && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--ink-secondary)]">Catatan Tamu</dt>
                <dd className="text-xs text-right max-w-[60%]">
                  {payment.notes}
                </dd>
              </div>
            )}
            {payment.verified_by_name && (
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[var(--ink-secondary)]">Diverifikasi Oleh</dt>
                <dd className="text-xs text-right">
                  <div className="font-semibold text-[var(--slate)]">
                    {payment.verified_by_name}
                  </div>
                  <div className="text-[var(--ink-secondary)]">
                    {formatDateTimeId(payment.verified_at)}
                  </div>
                </dd>
              </div>
            )}
          </dl>

          {/* Verification Controls (Manual proof payments only) */}
          {canVerify && !isGateway && (
            <div className="space-y-3 pt-1">
              <div className="space-y-1.5">
                <label
                  htmlFor="verify-note"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Catatan Verifikasi{" "}
                  <span className="font-normal text-[var(--ink-secondary)]">
                    (wajib diisi jika menolak)
                  </span>
                </label>
                <textarea
                  id="verify-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Misal: Mutasi masuk sesuai nominal, atau Bukti transfer buram / nominal kurang"
                  className="field-input resize-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {isGateway ? (
          <div className="pt-5 mt-6 border-t border-[var(--border)] flex flex-wrap items-center justify-end gap-2">
            {payment.status === "pending_payment" ? (
              <>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => handleGatewayAction("expire")}
                  className="btn-secondary text-xs py-2"
                >
                  Kedaluwarsa
                </button>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => handleGatewayAction("fail")}
                  className="inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-3 py-2 text-xs font-semibold text-[#9b2c2c] hover:bg-[#fae2e4] disabled:opacity-50 cursor-pointer"
                >
                  <XCircle aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Gagal</span>
                </button>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => handleGatewayAction("pay")}
                  className="btn-primary text-xs py-2"
                >
                  <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>
                    {syncing ? "Memproses..." : "Simulasikan Berhasil (Lunas)"}
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary text-xs py-2"
              >
                Tutup
              </button>
            )}
          </div>
        ) : (
          canVerify && (
            <div className="pt-5 mt-6 border-t border-[var(--border)] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => handleAction("rejected")}
                className="inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-3.5 py-2 text-xs font-semibold text-[#9b2c2c] hover:bg-[#fae2e4] disabled:opacity-50 cursor-pointer"
              >
                <XCircle aria-hidden="true" className="w-3.5 h-3.5" />
                <span>
                  {submitting === "rejected"
                    ? "Memproses..."
                    : "Tolak (Ditolak)"}
                </span>
              </button>
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => handleAction("paid")}
                className="btn-primary text-xs py-2"
              >
                <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                <span>
                  {submitting === "paid"
                    ? "Memproses..."
                    : "Verifikasi Valid (Lunas)"}
                </span>
              </button>
            </div>
          )
        )}
      </div>
    </div>
  );
}
