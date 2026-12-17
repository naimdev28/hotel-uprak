import type {
  PaymentMethod,
  PaymentStatus,
  ReservationStatus,
  RoomStatus,
  UserRole,
} from "./types";

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateId(dateStr: string): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatDateTimeId(dateStr?: string | null): string {
  if (!dateStr) return "-";
  const normalized = dateStr.includes("T") ? dateStr : dateStr.replace(" ", "T");
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  manajer: "Manajer",
  petugas: "Petugas",
};

export const ROOM_STATUS_LABELS: Record<RoomStatus, string> = {
  available: "Tersedia",
  occupied: "Terisi",
  cleaning: "Pembersihan",
  maintenance: "Perbaikan",
};

export const RESERVATION_STATUS_LABELS: Record<ReservationStatus, string> = {
  reserved: "Dipesan",
  checked_in: "Check-In",
  checked_out: "Check-Out",
  cancelled: "Dibatalkan",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  qris: "QRIS",
  bank_transfer: "Transfer Bank",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Belum Dibayar",
  pending_payment: "Menunggu Pembayaran",
  pending_verification: "Menunggu Verifikasi",
  paid: "Berhasil",
  expired: "Kedaluwarsa",
  failed: "Gagal",
  rejected: "Ditolak",
};

export const GATEWAY_CHANNEL_LABELS: Record<string, string> = {
  qris: "QRIS",
  bca: "BCA Virtual Account",
  bri: "BRI Virtual Account",
  bni: "BNI Virtual Account",
  mandiri: "Mandiri Bill Payment",
  permata: "Permata Virtual Account",
  cimb: "CIMB Niaga Virtual Account",
};
