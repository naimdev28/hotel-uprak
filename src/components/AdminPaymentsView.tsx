"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Eye,
  Pencil,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { AppShell } from "./AppShell";
import {
  PaymentMethodBadge,
  PaymentStatusBadge,
  UserActiveBadge,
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
  PaymentRecord,
  PaymentSettingsRecord,
  SessionUser,
} from "@/lib/types";

const PAGE_SIZE = 10;

interface PaymentSummary {
  pending_payment_count?: number;
  pending_count: number;
  paid_count: number;
  expired_count?: number;
  failed_count?: number;
  rejected_count: number;
  total_paid_amount: number;
  total_pending_amount: number;
  qris_paid_amount: number;
  bank_paid_amount: number;
}

interface GatewayStatusInfo {
  provider: string;
  configured: boolean;
  mode: "production" | "sandbox";
  merchantName: string;
}

export function AdminPaymentsView({ user }: { user: SessionUser }) {
  const [activeTab, setActiveTab] = useState<"transactions" | "settings">(
    "transactions"
  );
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [summary, setSummary] = useState<PaymentSummary>({
    pending_count: 0,
    paid_count: 0,
    rejected_count: 0,
    total_paid_amount: 0,
    total_pending_amount: 0,
    qris_paid_amount: 0,
    bank_paid_amount: 0,
  });
  const [qris, setQris] = useState<PaymentSettingsRecord | null>(null);
  const [bankAccounts, setBankAccounts] = useState<BankAccountRecord[]>([]);
  const [gatewayInfo, setGatewayInfo] = useState<GatewayStatusInfo | null>(
    null
  );
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Payment list filters
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedPayment, setSelectedPayment] = useState<PaymentRecord | null>(
    null
  );

  // QRIS settings form
  const [qrisMerchantName, setQrisMerchantName] = useState("");
  const [qrisNotes, setQrisNotes] = useState("");
  const [qrisActive, setQrisActive] = useState(false);
  const [qrisImageUrl, setQrisImageUrl] = useState<string | null>(null);
  const [qrisPathname, setQrisPathname] = useState<string | null>(null);
  const [qrisFile, setQrisFile] = useState<File | null>(null);
  const [qrisPreview, setQrisPreview] = useState<string | null>(null);
  const [savingQris, setSavingQris] = useState(false);

  // Bank account form
  const [showBankForm, setShowBankForm] = useState(false);
  const [editingBankId, setEditingBankId] = useState<number | null>(null);
  const [bankForm, setBankForm] = useState({
    bank_name: "",
    account_number: "",
    account_holder: "",
    is_active: true,
  });
  const [savingBank, setSavingBank] = useState(false);
  const [confirmDeleteBankId, setConfirmDeleteBankId] = useState<number | null>(
    null
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [payRes, setRes] = await Promise.all([
        fetch("/api/payments"),
        fetch("/api/payment-settings"),
      ]);
      const payData = await payRes.json();
      const setData = await setRes.json();
      if (!payRes.ok) {
        throw new Error(payData.error || "Gagal memuat data pembayaran.");
      }
      if (!setRes.ok) {
        throw new Error(
          setData.error || "Gagal memuat pengaturan pembayaran."
        );
      }

      setPayments(payData.payments || []);
      if (payData.summary) setSummary(payData.summary);

      const loadedQris: PaymentSettingsRecord | null = setData.qris || null;
      setQris(loadedQris);
      setQrisMerchantName(loadedQris?.qris_merchant_name || "");
      setQrisNotes(loadedQris?.qris_notes || "");
      setQrisImageUrl(loadedQris?.qris_image_url || null);
      setQrisPathname(loadedQris?.qris_pathname || null);
      setQrisActive(Boolean(loadedQris?.is_qris_active));
      setBankAccounts(setData.bankAccounts || []);
      setGatewayInfo(setData.gateway || null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat manajemen pembayaran."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, methodFilter]);

  useEffect(() => {
    return () => {
      if (qrisPreview) URL.revokeObjectURL(qrisPreview);
    };
  }, [qrisPreview]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      const matchStatus = statusFilter === "all" || p.status === statusFilter;
      const matchMethod =
        methodFilter === "all" || p.payment_method === methodFilter;
      const matchQuery =
        !q ||
        p.booking_code.toLowerCase().includes(q) ||
        p.guest_name.toLowerCase().includes(q) ||
        p.room_number.toLowerCase().includes(q) ||
        (p.gateway_transaction_id || "").toLowerCase().includes(q) ||
        (p.gateway_order_id || "").toLowerCase().includes(q) ||
        (p.payer_name || "").toLowerCase().includes(q);
      return matchStatus && matchMethod && matchQuery;
    });
  }, [payments, statusFilter, methodFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / PAGE_SIZE));
  const paginatedPayments = filteredPayments.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  function handleQrisFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    if (qrisPreview) {
      URL.revokeObjectURL(qrisPreview);
      setQrisPreview(null);
    }
    setQrisFile(file);
    if (file) {
      setQrisPreview(URL.createObjectURL(file));
      setQrisActive(true);
    }
  }

  async function handleSaveQris(e: React.FormEvent) {
    e.preventDefault();
    setSavingQris(true);
    setError(null);
    setNotice(null);

    try {
      let finalUrl = qrisImageUrl;
      let finalPathname = qrisPathname;

      if (qrisFile) {
        const fd = new FormData();
        fd.append("file", qrisFile);
        fd.append("purpose", "qris");

        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          body: fd,
        });
        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok) {
          throw new Error(
            uploadJson.error || "Gagal mengunggah gambar QRIS hotel."
          );
        }
        finalUrl = uploadJson.url;
        finalPathname = uploadJson.pathname;
      }

      if (qrisActive && !finalUrl) {
        throw new Error(
          "Unggah gambar QRIS asli hotel terlebih dahulu sebelum mengaktifkan metode QRIS."
        );
      }

      const res = await fetch("/api/payment-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qris_image_url: finalUrl,
          qris_pathname: finalPathname,
          qris_merchant_name: qrisMerchantName.trim() || null,
          qris_notes: qrisNotes.trim() || null,
          is_qris_active: qrisActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan pengaturan QRIS.");
      }

      setQrisFile(null);
      if (qrisPreview) {
        URL.revokeObjectURL(qrisPreview);
        setQrisPreview(null);
      }
      setNotice("Pengaturan QRIS hotel berhasil disimpan permanen.");
      await loadAll();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan pengaturan QRIS."
      );
    } finally {
      setSavingQris(false);
    }
  }

  async function handleRemoveQrisImage() {
    setSavingQris(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/payment-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qris_image_url: null,
          qris_pathname: null,
          qris_merchant_name: qrisMerchantName.trim() || null,
          qris_notes: qrisNotes.trim() || null,
          is_qris_active: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus gambar QRIS.");
      }
      setQrisFile(null);
      if (qrisPreview) {
        URL.revokeObjectURL(qrisPreview);
        setQrisPreview(null);
      }
      setNotice("Gambar QRIS dihapus dan metode QRIS dinonaktifkan.");
      await loadAll();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus gambar QRIS."
      );
    } finally {
      setSavingQris(false);
    }
  }

  function openNewBankForm() {
    setEditingBankId(null);
    setBankForm({
      bank_name: "",
      account_number: "",
      account_holder: "",
      is_active: true,
    });
    setShowBankForm(true);
    setError(null);
  }

  function openEditBankForm(acc: BankAccountRecord) {
    setEditingBankId(acc.id);
    setBankForm({
      bank_name: acc.bank_name,
      account_number: acc.account_number,
      account_holder: acc.account_holder,
      is_active: Boolean(acc.is_active),
    });
    setShowBankForm(true);
    setError(null);
  }

  async function handleSaveBank(e: React.FormEvent) {
    e.preventDefault();
    setSavingBank(true);
    setError(null);
    setNotice(null);

    try {
      const url = editingBankId
        ? `/api/bank-accounts/${editingBankId}`
        : "/api/bank-accounts";
      const method = editingBankId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bankForm),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan rekening bank.");
      }

      setShowBankForm(false);
      setEditingBankId(null);
      setNotice(
        editingBankId
          ? `Rekening ${bankForm.bank_name} berhasil diperbarui.`
          : `Rekening ${bankForm.bank_name} berhasil ditambahkan.`
      );
      await loadAll();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan rekening bank."
      );
    } finally {
      setSavingBank(false);
    }
  }

  async function handleDeleteBank(id: number) {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/bank-accounts/${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus rekening bank.");
      }
      setConfirmDeleteBankId(null);
      setNotice("Rekening bank berhasil dihapus.");
      await loadAll();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus rekening bank."
      );
    }
  }

  const displayedQrisImg = qrisPreview || qrisImageUrl;

  return (
    <AppShell
      user={user}
      title="Manajemen Pembayaran"
      subtitle="Pantau transaksi pembayaran tamu serta kelola QRIS resmi dan rekening transfer bank Hotel Yeoyu."
      actions={
        <button
          type="button"
          onClick={() => {
            setActiveTab("settings");
            openNewBankForm();
          }}
          className="btn-primary"
        >
          <Plus aria-hidden="true" className="w-4 h-4" />
          <span>Tambah Rekening</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Top Unboxed Metrics Strip */}
        <section
          aria-label="Ringkasan pembayaran"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-b border-[var(--border)] pb-5"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <Clock aria-hidden="true" className="w-3.5 h-3.5 text-[#d69e2e]" />
              <span>Menunggu Verifikasi</span>
            </div>
            <div className="font-mono-code text-2xl font-bold text-[#8a580c]">
              {loading ? "—" : Number(summary.pending_count)}
            </div>
            <div className="text-[11px] font-mono-code text-[var(--ink-secondary)]">
              {loading ? "" : formatRupiah(Number(summary.total_pending_amount))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <CheckCircle2
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--teal)]"
              />
              <span>Terverifikasi Lunas</span>
            </div>
            <div className="font-mono-code text-2xl font-bold text-[#175e5b]">
              {loading ? "—" : Number(summary.paid_count)}
            </div>
            <div className="text-[11px] font-mono-code text-[var(--ink-secondary)]">
              {loading ? "" : formatRupiah(Number(summary.total_paid_amount))}
            </div>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <XCircle aria-hidden="true" className="w-3.5 h-3.5 text-[#c53030]" />
              <span>Ditolak</span>
            </div>
            <div className="font-mono-code text-2xl font-bold text-[#9b2c2c]">
              {loading ? "—" : Number(summary.rejected_count)}
            </div>
            <div className="text-[11px] text-[var(--ink-secondary)]">
              Perlu unggah ulang bukti
            </div>
          </div>

          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)]">
              <Banknote
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--teal)]"
              />
              <span>Metode Aktif</span>
            </div>
            <div className="text-sm font-bold text-[var(--slate)] pt-1">
              QRIS:{" "}
              <span
                className={
                  qris?.is_qris_active && qris?.qris_image_url
                    ? "text-[#175e5b]"
                    : "text-[var(--ink-secondary)] font-medium"
                }
              >
                {qris?.is_qris_active && qris?.qris_image_url
                  ? "Aktif"
                  : "Belum diatur"}
              </span>
            </div>
            <div className="text-xs text-[var(--ink-secondary)]">
              Bank aktif:{" "}
              <span className="font-mono-code font-semibold text-[var(--slate)]">
                {bankAccounts.filter((b) => b.is_active).length}
              </span>{" "}
              rekening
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

        {/* Tabs */}
        <div className="panel-surface overflow-hidden">
          <div className="px-5 pt-4 border-b border-[var(--border)] bg-[var(--surface-muted)] flex items-center gap-6" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "transactions"}
              onClick={() => setActiveTab("transactions")}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 ${
                activeTab === "transactions"
                  ? "border-[var(--teal)] text-[var(--slate)]"
                  : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--slate)]"
              }`}
            >
              <CreditCard aria-hidden="true" className="w-4 h-4" />
              <span>Daftar Pembayaran ({payments.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "settings"}
              onClick={() => setActiveTab("settings")}
              className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 ${
                activeTab === "settings"
                  ? "border-[var(--teal)] text-[var(--slate)]"
                  : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--slate)]"
              }`}
            >
              <QrCode aria-hidden="true" className="w-4 h-4" />
              <span>Pengaturan QRIS &amp; Rekening Bank</span>
            </button>
          </div>

          {/* TAB 1: TRANSACTIONS */}
          {activeTab === "transactions" && (
            <div>
              <div className="p-4 border-b border-[var(--border)] flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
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
                    placeholder="Cari kode booking, nama tamu, kamar..."
                    className="field-input pl-9 py-1.5"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label="Filter metode pembayaran"
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value)}
                    className="field-input w-auto py-1.5 text-xs"
                  >
                    <option value="all">Semua Metode</option>
                    <option value="qris">QRIS</option>
                    <option value="bank_transfer">Transfer Bank</option>
                  </select>

                  <div className="flex items-center gap-3 overflow-x-auto">
                    {[
                      { key: "all", label: "Semua" },
                      {
                        key: "pending_payment",
                        label: "Menunggu Pembayaran",
                      },
                      {
                        key: "pending_verification",
                        label: "Menunggu Verifikasi",
                      },
                      { key: "paid", label: "Berhasil" },
                      { key: "expired", label: "Kedaluwarsa" },
                      { key: "failed", label: "Gagal" },
                      { key: "rejected", label: "Ditolak" },
                    ].map((f) => {
                      const active = statusFilter === f.key;
                      return (
                        <button
                          key={f.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setStatusFilter(f.key)}
                          className={`pb-1 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                            active
                              ? "border-[var(--teal)] text-[var(--slate)]"
                              : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--slate)]"
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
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
                        Total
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
                          {payments.length === 0
                            ? "Belum ada transaksi pembayaran yang masuk."
                            : "Tidak ada data pembayaran yang cocok dengan filter."}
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
                            <div className="font-mono-code text-xs text-[var(--slate)] max-w-[180px] truncate" title={p.gateway_transaction_id || p.gateway_order_id || `PAY-${p.id}`}>
                              {p.gateway_transaction_id ||
                                p.gateway_order_id ||
                                `PAY-${p.id}`}
                            </div>
                            <div className="text-[11px] text-[var(--ink-secondary)]">
                              {p.gateway_provider === "midtrans"
                                ? "Midtrans"
                                : "Manual"}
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
                              <div className="text-[11px] text-[var(--ink-secondary)] mt-1">
                                {p.bank_name_snapshot} ·{" "}
                                <span className="font-mono-code">
                                  {p.account_number_snapshot}
                                </span>
                              </div>
                            ) : null}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-code text-xs font-semibold text-[var(--slate)] whitespace-nowrap">
                            {formatRupiah(p.amount)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <PaymentStatusBadge status={p.status} />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setSelectedPayment(p)}
                              className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--slate)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                            >
                              <Eye
                                aria-hidden="true"
                                className="w-3.5 h-3.5 text-[var(--teal)]"
                              />
                              <span>
                                {p.gateway_provider === "midtrans"
                                  ? "Detail & Sinkron"
                                  : "Periksa Bukti"}
                              </span>
                            </button>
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
            </div>
          )}

          {/* TAB 2: PAYMENT GATEWAY + MANUAL QRIS & BANK ACCOUNT SETTINGS */}
          {activeTab === "settings" && (
            <div className="p-5 sm:p-6 space-y-8">
              {/* Midtrans Gateway Status Card */}
              <div className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-muted)] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldCheck
                      aria-hidden="true"
                      className="w-4 h-4 text-[var(--teal)]"
                    />
                    <span className="text-sm font-bold text-[var(--slate)]">
                      Payment Gateway Online — Midtrans Core API
                    </span>
                    <span
                      className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${
                        gatewayInfo?.configured
                          ? "bg-[#eaf5f4] text-[#175e5b] border-[#b9deda]"
                          : "bg-[#fef6e7] text-[#8a580c] border-[#f0d8a8]"
                      }`}
                    >
                      {gatewayInfo?.configured
                        ? `Aktif (${gatewayInfo.mode === "production" ? "Production" : "Sandbox"})`
                        : "Belum Dikonfigurasi"}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] max-w-2xl leading-relaxed">
                    Mendukung <strong>QRIS otomatis</strong> dan{" "}
                    <strong>
                      Virtual Account BCA, BRI, BNI, Mandiri, Permata, &amp;
                      CIMB Niaga
                    </strong>
                    . Kunci rahasia (<code>MIDTRANS_SERVER_KEY</code>) disimpan
                    hanya di Environment Variables server Vercel (tidak pernah
                    dikirim ke browser).
                  </p>
                </div>

                <div className="space-y-1.5 shrink-0">
                  <div className="text-[11px] font-semibold text-[var(--slate)]">
                    URL Webhook Midtrans (Payment Notification URL)
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="rounded-[4px] border border-[var(--border)] bg-white px-2.5 py-1.5 text-[11px] font-mono-code text-[var(--slate)]">
                      {typeof window !== "undefined"
                        ? `${window.location.origin}/api/payments/midtrans/webhook`
                        : "https://hotel-uprak.vercel.app/api/payments/midtrans/webhook"}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        const url = `${window.location.origin}/api/payments/midtrans/webhook`;
                        try {
                          await navigator.clipboard.writeText(url);
                          setCopiedWebhook(true);
                          setTimeout(() => setCopiedWebhook(false), 2000);
                        } catch {
                          // ignore
                        }
                      }}
                      className="btn-secondary text-xs py-1.5 px-2.5"
                    >
                      {copiedWebhook ? (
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
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-12 gap-8 items-start">
              {/* Left: QRIS Settings */}
              <form
                onSubmit={handleSaveQris}
                className="lg:col-span-5 space-y-4 lg:border-r lg:border-[var(--border)] lg:pr-8"
              >
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--slate)]">
                    <QrCode
                      aria-hidden="true"
                      className="w-4 h-4 text-[var(--teal)]"
                    />
                    <span>Pengaturan QRIS Hotel</span>
                  </div>
                  <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                    Unggah gambar QRIS asli milik Hotel Yeoyu. Gambar disimpan
                    secara permanen dan ditampilkan kepada tamu saat memilih
                    metode QRIS.
                  </p>
                </div>

                {/* Preview Box */}
                <div className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-muted)] p-4 flex flex-col items-center justify-center min-h-56 text-center">
                  {displayedQrisImg ? (
                    <div className="space-y-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={displayedQrisImg}
                        alt="Pratinjau QRIS Hotel Yeoyu"
                        className="max-h-52 w-auto mx-auto rounded-[4px] border border-[var(--border)] bg-white p-2 object-contain"
                      />
                      {qrisFile && (
                        <div className="text-[11px] font-medium text-[var(--teal)]">
                          Gambar baru dipilih ({qrisFile.name}) — klik Simpan
                          untuk menerapkan
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 py-4">
                      <QrCode
                        aria-hidden="true"
                        className="w-10 h-10 text-[var(--ink-secondary)]/50 mx-auto"
                      />
                      <div className="text-xs font-semibold text-[var(--slate)]">
                        Belum Ada Gambar QRIS Diunggah
                      </div>
                      <p className="text-[11px] text-[var(--ink-secondary)] max-w-xs">
                        Unggah file PNG, JPG, atau WebP QRIS resmi hotel agar
                        metode QRIS tersedia bagi tamu.
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="qris-file"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Unggah / Ganti Gambar QRIS (PNG, JPG, WebP · maks. 4 MB)
                  </label>
                  <input
                    id="qris-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrisFileChange}
                    className="field-input file:mr-3 file:rounded-[4px] file:border-0 file:bg-[var(--soft-teal-tint)] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#175e5b] hover:file:bg-[#d7eeec] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="qris-merchant"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Nama Merchant QRIS
                  </label>
                  <input
                    id="qris-merchant"
                    type="text"
                    value={qrisMerchantName}
                    onChange={(e) => setQrisMerchantName(e.target.value)}
                    placeholder="Contoh: Hotel Yeoyu"
                    className="field-input"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="qris-notes"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Instruksi Tambahan QRIS (opsional)
                  </label>
                  <textarea
                    id="qris-notes"
                    rows={2}
                    value={qrisNotes}
                    onChange={(e) => setQrisNotes(e.target.value)}
                    placeholder="Contoh: Pastikan nama merchant sesuai sebelum menekan bayar"
                    className="field-input resize-none"
                  />
                </div>

                <label
                  htmlFor="qris-active"
                  className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--slate)] cursor-pointer"
                >
                  <input
                    id="qris-active"
                    type="checkbox"
                    checked={qrisActive}
                    onChange={(e) => setQrisActive(e.target.checked)}
                    className="accent-[var(--teal)]"
                  />
                  <span>Aktifkan metode pembayaran QRIS untuk tamu</span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  {qrisImageUrl ? (
                    <button
                      type="button"
                      disabled={savingQris}
                      onClick={handleRemoveQrisImage}
                      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#f5c2c7] bg-white px-3 py-2 text-xs font-medium text-[#9b2c2c] hover:bg-[#fdf0f1] disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                      <span>Hapus QRIS</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <button
                    type="submit"
                    disabled={savingQris}
                    className="btn-primary text-xs py-2"
                  >
                    <Upload aria-hidden="true" className="w-3.5 h-3.5" />
                    <span>
                      {savingQris ? "Menyimpan..." : "Simpan Pengaturan QRIS"}
                    </span>
                  </button>
                </div>
              </form>

              {/* Right: Bank Accounts Management */}
              <div className="lg:col-span-7 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--slate)]">
                      <Building2
                        aria-hidden="true"
                        className="w-4 h-4 text-[var(--teal)]"
                      />
                      <span>Rekening Transfer Bank Resmi</span>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Tambahkan rekening bank asli hotel yang digunakan tamu
                      untuk pembayaran transfer manual.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={openNewBankForm}
                    className="btn-secondary text-xs py-1.5"
                  >
                    <Plus aria-hidden="true" className="w-3.5 h-3.5 text-[var(--teal)]" />
                    <span>Tambah Rekening</span>
                  </button>
                </div>

                {showBankForm && (
                  <form
                    onSubmit={handleSaveBank}
                    className="panel-elevated animate-panel-in p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                      <h3 className="text-sm font-bold text-[var(--slate)]">
                        {editingBankId
                          ? "Edit Rekening Bank"
                          : "Tambah Rekening Bank Baru"}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowBankForm(false)}
                        aria-label="Tutup form rekening"
                        className="p-1 rounded hover:bg-[var(--bg-canvas)] text-[var(--ink-secondary)] cursor-pointer"
                      >
                        <X aria-hidden="true" className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="bank-name"
                          className="block text-xs font-semibold text-[var(--slate)]"
                        >
                          Nama Bank
                        </label>
                        <input
                          id="bank-name"
                          type="text"
                          required
                          value={bankForm.bank_name}
                          onChange={(e) =>
                            setBankForm({
                              ...bankForm,
                              bank_name: e.target.value,
                            })
                          }
                          placeholder="Contoh: BCA, Mandiri, BNI, BRI"
                          className="field-input"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="bank-number"
                          className="block text-xs font-semibold text-[var(--slate)]"
                        >
                          Nomor Rekening
                        </label>
                        <input
                          id="bank-number"
                          type="text"
                          required
                          value={bankForm.account_number}
                          onChange={(e) =>
                            setBankForm({
                              ...bankForm,
                              account_number: e.target.value,
                            })
                          }
                          placeholder="Masukkan nomor rekening asli"
                          className="field-input font-mono-code"
                        />
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <label
                          htmlFor="bank-holder"
                          className="block text-xs font-semibold text-[var(--slate)]"
                        >
                          Nama Pemilik Rekening (a.n.)
                        </label>
                        <input
                          id="bank-holder"
                          type="text"
                          required
                          value={bankForm.account_holder}
                          onChange={(e) =>
                            setBankForm({
                              ...bankForm,
                              account_holder: e.target.value,
                            })
                          }
                          placeholder="Nama pemilik sesuai buku tabungan / rekening"
                          className="field-input"
                        />
                      </div>
                    </div>

                    <label
                      htmlFor="bank-active"
                      className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--slate)] cursor-pointer"
                    >
                      <input
                        id="bank-active"
                        type="checkbox"
                        checked={bankForm.is_active}
                        onChange={(e) =>
                          setBankForm({
                            ...bankForm,
                            is_active: e.target.checked,
                          })
                        }
                        className="accent-[var(--teal)]"
                      />
                      <span>Aktifkan rekening ini pada halaman pembayaran</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowBankForm(false)}
                        className="btn-secondary text-xs py-1.5"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={savingBank}
                        className="btn-primary text-xs py-1.5"
                      >
                        {savingBank
                          ? "Menyimpan..."
                          : editingBankId
                          ? "Simpan Perubahan"
                          : "Simpan Rekening"}
                      </button>
                    </div>
                  </form>
                )}

                {bankAccounts.length === 0 ? (
                  <div className="rounded-[6px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-muted)] p-8 text-center space-y-2">
                    <Building2
                      aria-hidden="true"
                      className="w-8 h-8 text-[var(--ink-secondary)]/50 mx-auto"
                    />
                    <div className="text-sm font-semibold text-[var(--slate)]">
                      Belum Ada Rekening Bank Terdaftar
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] max-w-sm mx-auto">
                      Klik <strong>Tambah Rekening</strong> untuk memasukkan
                      nama bank, nomor rekening, dan pemilik rekening resmi
                      Hotel Yeoyu.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border)] border border-[var(--border)] rounded-[6px] overflow-hidden">
                    {bankAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="p-4 bg-white hover:bg-[var(--surface-muted)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-[var(--slate)]">
                              {acc.bank_name}
                            </span>
                            <UserActiveBadge active={Boolean(acc.is_active)} />
                          </div>
                          <div className="font-mono-code text-sm font-semibold text-[var(--ink-primary)]">
                            {acc.account_number}
                          </div>
                          <div className="text-xs text-[var(--ink-secondary)]">
                            a.n. {acc.account_holder}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {confirmDeleteBankId === acc.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleDeleteBank(acc.id)}
                                className="rounded-[4px] bg-[#c53030] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#9b2c2c] cursor-pointer"
                              >
                                Yakin Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBankId(null)}
                                className="rounded-[4px] border border-[var(--border-strong)] bg-white px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] cursor-pointer"
                              >
                                Batal
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditBankForm(acc)}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--slate)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                              >
                                <Pencil
                                  aria-hidden="true"
                                  className="w-3 h-3 text-[var(--teal)]"
                                />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteBankId(acc.id)}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[#f5c2c7] bg-white px-2.5 py-1 text-xs font-medium text-[#9b2c2c] hover:bg-[#fdf0f1] cursor-pointer"
                              >
                                <Trash2
                                  aria-hidden="true"
                                  className="w-3 h-3"
                                />
                                <span>Hapus</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <PaymentProofDrawer
        payment={selectedPayment}
        canVerify
        onClose={() => setSelectedPayment(null)}
        onVerified={async (msg) => {
          setNotice(msg);
          await loadAll();
        }}
      />
    </AppShell>
  );
}
