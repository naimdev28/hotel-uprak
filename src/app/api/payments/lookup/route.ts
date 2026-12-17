import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { query } from "@/lib/db";
import { SUPPORTED_GATEWAY_CHANNELS } from "@/lib/payment-simulator";
import type {
  BankAccountRecord,
  PaymentRecord,
  PaymentSettingsRecord,
  ReservationStatus,
  RoomType,
} from "@/lib/types";

interface PublicReservationRow {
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
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const bookingCode = String(searchParams.get("booking_code") || "")
      .trim()
      .toUpperCase();

    if (!bookingCode) {
      return NextResponse.json(
        { error: "Masukkan kode booking terlebih dahulu." },
        { status: 400 }
      );
    }

    const resRows = await query<PublicReservationRow>(
      `SELECT
         r.id,
         r.booking_code,
         r.guest_name,
         rm.room_number,
         rm.room_type,
         r.check_in_date,
         r.check_out_date,
         r.nights,
         r.total_price,
         r.status
       FROM reservations r
       JOIN rooms rm ON rm.id = r.room_id
       WHERE UPPER(r.booking_code) = ?
       LIMIT 1`,
      [bookingCode]
    );

    const reservation = resRows[0];
    if (!reservation) {
      return NextResponse.json(
        {
          error: `Kode booking "${bookingCode}" tidak ditemukan. Periksa kembali kode booking Anda.`,
        },
        { status: 404 }
      );
    }

    const [paymentRows, qrisRows, bankAccounts] = await Promise.all([
      query<PaymentRecord>(
        `SELECT
           p.id,
           p.reservation_id,
           r.booking_code,
           r.guest_name,
           r.guest_phone,
           rm.room_number,
           rm.room_type,
           r.check_in_date,
           r.check_out_date,
           r.nights,
           r.status AS reservation_status,
           p.payment_method,
           p.bank_account_id,
           p.bank_name_snapshot,
           p.account_number_snapshot,
           p.account_holder_snapshot,
           p.amount,
           p.payer_name,
           p.proof_url,
           p.proof_pathname,
           p.proof_content_type,
           p.status,
           p.gateway_provider,
           p.gateway_order_id,
           p.gateway_transaction_id,
           p.gateway_bank,
           p.va_number,
           p.biller_code,
           p.qr_code_url,
           p.qr_string,
           p.expires_at,
           p.paid_at,
           p.gateway_raw_status,
           p.notes,
           p.verification_note,
           p.verified_by,
           u.name AS verified_by_name,
           p.verified_at,
           p.created_at
         FROM payments p
         JOIN reservations r ON r.id = p.reservation_id
         JOIN rooms rm ON rm.id = r.room_id
         LEFT JOIN users u ON u.id = p.verified_by
         WHERE p.reservation_id = ?
         ORDER BY p.id DESC`,
        [reservation.id]
      ),
      query<PaymentSettingsRecord>(
        `SELECT id, qris_image_url, qris_pathname, qris_merchant_name, qris_notes, is_qris_active, updated_by, updated_at
         FROM payment_settings
         WHERE id = 1 AND is_qris_active = 1 AND qris_image_url IS NOT NULL AND qris_image_url != ''
         LIMIT 1`
      ),
      query<BankAccountRecord>(
        `SELECT id, bank_name, account_number, account_holder, is_active, created_by, created_at
         FROM bank_accounts
         WHERE is_active = 1
         ORDER BY id ASC`
      ),
    ]);

    const latestPayment = paymentRows[0] || null;
    let checkinQrUrl: string | null = null;
    if (latestPayment?.status === "paid") {
      checkinQrUrl = await QRCode.toDataURL(
        `YEOYU-CHECKIN|${reservation.booking_code}|KAMAR-${reservation.room_number}|${reservation.guest_name}`,
        {
          width: 240,
          margin: 2,
          color: { dark: "#263B40", light: "#FFFFFF" },
          errorCorrectionLevel: "M",
        }
      );
    }

    return NextResponse.json({
      reservation,
      latestPayment,
      checkinQrUrl,
      paymentHistory: paymentRows,
      qris: qrisRows[0] || null,
      bankAccounts,
      gateway: {
        provider: "yeoyu_sim",
        configured: true,
        mode: "simulation",
        merchantName: "Hotel Yeoyu",
        channels: SUPPORTED_GATEWAY_CHANNELS,
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/payments/lookup error:", err);
    return NextResponse.json(
      { error: "Gagal mengambil detail tagihan reservasi." },
      { status: 500 }
    );
  }
}
