import { NextResponse } from "next/server";
import { getPool, query } from "@/lib/db";
import {
  cancelMidtransTransaction,
  chargeMidtrans,
  getMidtransConfig,
  isValidGatewayChannel,
} from "@/lib/midtrans";
import type { PaymentRecord } from "@/lib/types";

interface ReservationForCharge {
  id: number;
  booking_code: string;
  guest_name: string;
  guest_phone: string;
  guest_email: string | null;
  room_number: string;
  room_type: string;
  total_price: number;
  status: string;
}

export async function POST(request: Request) {
  try {
    const cfg = getMidtransConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        {
          error:
            "Payment gateway Midtrans belum dikonfigurasi di server. Admin perlu mengisi environment variable MIDTRANS_SERVER_KEY.",
          gatewayConfigured: false,
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const bookingCode = String(body?.booking_code || "")
      .trim()
      .toUpperCase();
    const channelRaw = String(body?.channel || "")
      .trim()
      .toLowerCase();

    if (!bookingCode) {
      return NextResponse.json(
        { error: "Kode booking wajib diisi." },
        { status: 400 }
      );
    }

    if (!isValidGatewayChannel(channelRaw)) {
      return NextResponse.json(
        {
          error:
            "Metode pembayaran tidak didukung. Pilih QRIS atau Virtual Account (BCA, BRI, BNI, Mandiri, Permata, CIMB).",
        },
        { status: 400 }
      );
    }

    const resRows = await query<ReservationForCharge>(
      `SELECT
         r.id,
         r.booking_code,
         r.guest_name,
         r.guest_phone,
         r.guest_email,
         rm.room_number,
         rm.room_type,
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
        { error: `Kode booking "${bookingCode}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    if (reservation.status === "cancelled") {
      return NextResponse.json(
        { error: "Reservasi yang dibatalkan tidak dapat dibayar." },
        { status: 400 }
      );
    }

    // Prevent double payment: check existing paid or active pending payments
    const existingRows = await query<PaymentRecord>(
      `SELECT *
       FROM payments
       WHERE reservation_id = ?
       ORDER BY id DESC
       LIMIT 10`,
      [reservation.id]
    );

    const alreadyPaid = existingRows.find((p) => p.status === "paid");
    if (alreadyPaid) {
      return NextResponse.json(
        {
          error: "Reservasi ini sudah berstatus Berhasil / Lunas.",
          payment: alreadyPaid,
        },
        { status: 409 }
      );
    }

    const pendingManual = existingRows.find(
      (p) => p.status === "pending_verification"
    );
    if (pendingManual) {
      return NextResponse.json(
        {
          error:
            "Bukti pembayaran manual Anda masih menunggu verifikasi petugas.",
        },
        { status: 409 }
      );
    }

    const nowMs = Date.now();
    const activePendingGateway = existingRows.find((p) => {
      if (p.status !== "pending_payment" || p.gateway_provider !== "midtrans") {
        return false;
      }
      if (!p.expires_at) return true;
      const exp = new Date(
        p.expires_at.includes("T") ? p.expires_at : `${p.expires_at.replace(" ", "T")}+07:00`
      );
      return Number.isNaN(exp.getTime()) || exp.getTime() > nowMs + 60_000;
    });

    // Idempotent reuse when customer requests the same active payment channel
    if (
      activePendingGateway &&
      activePendingGateway.gateway_bank === channelRaw
    ) {
      return NextResponse.json({
        reused: true,
        payment: activePendingGateway,
      });
    }

    const pool = getPool();

    // If customer switches payment channel while another order is pending, cancel the old one cleanly
    if (activePendingGateway?.gateway_order_id) {
      await cancelMidtransTransaction(activePendingGateway.gateway_order_id);
      await pool.execute(
        "UPDATE payments SET status = 'expired', gateway_raw_status = 'cancel' WHERE id = ? AND status = 'pending_payment'",
        [activePendingGateway.id]
      );
    }

    // Create a unique order_id for Midtrans Core API
    const uniqueSuffix = Date.now().toString().slice(-6);
    const orderId = `YEOYU-${reservation.booking_code}-${uniqueSuffix}`;

    const charge = await chargeMidtrans({
      orderId,
      amount: Number(reservation.total_price),
      channel: channelRaw,
      bookingCode: reservation.booking_code,
      roomLabel: `Kamar ${reservation.room_number} (${reservation.room_type})`,
      guestName: reservation.guest_name,
      guestEmail: reservation.guest_email || "tamu@hotelyeoyu.id",
      guestPhone: reservation.guest_phone,
    });

    const [insertResult] = await pool.execute(
      `INSERT INTO payments (
         reservation_id,
         payment_method,
         bank_name_snapshot,
         account_number_snapshot,
         account_holder_snapshot,
         amount,
         payer_name,
         proof_url,
         status,
         gateway_provider,
         gateway_order_id,
         gateway_transaction_id,
         gateway_bank,
         va_number,
         biller_code,
         qr_code_url,
         qr_string,
         expires_at,
         gateway_raw_status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, 'midtrans', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reservation.id,
        charge.paymentMethod,
        charge.bankName,
        charge.vaNumber,
        charge.recipientName,
        Number(reservation.total_price),
        reservation.guest_name,
        charge.mappedStatus,
        charge.orderId,
        charge.transactionId || null,
        charge.gatewayBank,
        charge.vaNumber,
        charge.billerCode,
        charge.qrCodeUrl,
        charge.qrString,
        charge.expiryTime,
        charge.transactionStatus,
      ]
    );

    const insertId = (insertResult as { insertId: number }).insertId;
    const createdRows = await query<PaymentRecord>(
      `SELECT
         p.*,
         r.booking_code,
         r.guest_name,
         r.guest_phone,
         rm.room_number,
         rm.room_type,
         r.check_in_date,
         r.check_out_date,
         r.nights,
         r.status AS reservation_status,
         u.name AS verified_by_name
       FROM payments p
       JOIN reservations r ON r.id = p.reservation_id
       JOIN rooms rm ON rm.id = r.room_id
       LEFT JOIN users u ON u.id = p.verified_by
       WHERE p.id = ?
       LIMIT 1`,
      [insertId]
    );

    return NextResponse.json(
      {
        reused: false,
        payment: createdRows[0],
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("POST /api/payments/gateway/charge error:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Gagal membuat transaksi pembayaran ke payment gateway.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
