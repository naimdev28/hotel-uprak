import { NextResponse } from "next/server";
import { getPool, query } from "@/lib/db";
import {
  createSimulatedCharge,
  isValidGatewayChannel,
} from "@/lib/payment-simulator";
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

    // Prevent double payment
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

    const nowMs = Date.now();
    const activePending = existingRows.find((p) => {
      if (p.status !== "pending_payment") return false;
      if (!p.expires_at) return true;
      const exp = new Date(
        p.expires_at.includes("T")
          ? p.expires_at
          : `${p.expires_at.replace(" ", "T")}Z`
      );
      return Number.isNaN(exp.getTime()) || exp.getTime() > nowMs + 30_000;
    });

    // Idempotent reuse if requesting the same active channel
    if (activePending && activePending.gateway_bank === channelRaw) {
      return NextResponse.json({
        reused: true,
        payment: activePending,
      });
    }

    const pool = getPool();

    // Expire previous pending order when guest switches method/bank
    if (activePending) {
      await pool.execute(
        "UPDATE payments SET status = 'expired', gateway_raw_status = 'switched' WHERE id = ? AND status = 'pending_payment'",
        [activePending.id]
      );
    }

    const uniqueSuffix = Date.now().toString().slice(-6);
    const orderId = `YEOYU-${reservation.booking_code}-${uniqueSuffix}`;

    const charge = await createSimulatedCharge({
      orderId,
      amount: Number(reservation.total_price),
      channel: channelRaw,
      bookingCode: reservation.booking_code,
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
       ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'pending_payment', 'yeoyu_sim', ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        reservation.id,
        charge.paymentMethod,
        charge.bankName,
        charge.vaNumber,
        charge.recipientName,
        Number(reservation.total_price),
        reservation.guest_name,
        charge.orderId,
        charge.transactionId,
        charge.gatewayBank,
        charge.vaNumber,
        charge.billerCode,
        charge.qrCodeUrl,
        charge.qrString,
        charge.expiryTime,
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
    return NextResponse.json(
      { error: "Gagal membuat instruksi pembayaran simulasi." },
      { status: 500 }
    );
  }
}
