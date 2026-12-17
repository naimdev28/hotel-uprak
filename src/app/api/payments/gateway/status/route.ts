import { NextResponse } from "next/server";
import { getPool, query } from "@/lib/db";
import type { PaymentRecord } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const paymentId = Number(body?.payment_id || 0);
    const bookingCode = String(body?.booking_code || "")
      .trim()
      .toUpperCase();
    const action = String(body?.action || "check")
      .trim()
      .toLowerCase();

    if (!["check", "pay", "expire", "fail"].includes(action)) {
      return NextResponse.json(
        { error: "Aksi simulasi tidak valid." },
        { status: 400 }
      );
    }

    let paymentRow:
      | {
          id: number;
          reservation_id: number;
          amount: number;
          status: string;
          expires_at: string | null;
        }
      | undefined;

    if (Number.isInteger(paymentId) && paymentId > 0) {
      const rows = await query<{
        id: number;
        reservation_id: number;
        amount: number;
        status: string;
        expires_at: string | null;
      }>(
        "SELECT id, reservation_id, amount, status, expires_at FROM payments WHERE id = ? LIMIT 1",
        [paymentId]
      );
      paymentRow = rows[0];
    } else if (bookingCode) {
      const rows = await query<{
        id: number;
        reservation_id: number;
        amount: number;
        status: string;
        expires_at: string | null;
      }>(
        `SELECT p.id, p.reservation_id, p.amount, p.status, p.expires_at
         FROM payments p
         JOIN reservations r ON r.id = p.reservation_id
         WHERE UPPER(r.booking_code) = ?
         ORDER BY p.id DESC
         LIMIT 1`,
        [bookingCode]
      );
      paymentRow = rows[0];
    } else {
      return NextResponse.json(
        { error: "Sertakan payment_id atau booking_code." },
        { status: 400 }
      );
    }

    if (!paymentRow) {
      return NextResponse.json(
        { error: "Transaksi pembayaran tidak ditemukan." },
        { status: 404 }
      );
    }

    const pool = getPool();

    if (action === "pay") {
      if (paymentRow.status === "paid") {
        // Already paid — idempotent
      } else if (paymentRow.status !== "pending_payment") {
        return NextResponse.json(
          {
            error:
              "Transaksi ini sudah tidak aktif. Silakan buat transaksi pembayaran baru.",
          },
          { status: 409 }
        );
      } else {
        await pool.execute(
          `UPDATE payments
           SET status = 'paid',
               gateway_raw_status = 'simulated_paid',
               paid_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [paymentRow.id]
        );
      }
    } else if (action === "expire") {
      if (paymentRow.status === "pending_payment") {
        await pool.execute(
          `UPDATE payments
           SET status = 'expired',
               gateway_raw_status = 'simulated_expired'
           WHERE id = ?`,
          [paymentRow.id]
        );
      }
    } else if (action === "fail") {
      if (paymentRow.status === "pending_payment") {
        await pool.execute(
          `UPDATE payments
           SET status = 'failed',
               gateway_raw_status = 'simulated_failed'
           WHERE id = ?`,
          [paymentRow.id]
        );
      }
    } else if (
      action === "check" &&
      paymentRow.status === "pending_payment" &&
      paymentRow.expires_at
    ) {
      const exp = new Date(
        paymentRow.expires_at.includes("T")
          ? paymentRow.expires_at
          : `${paymentRow.expires_at.replace(" ", "T")}Z`
      );
      if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
        await pool.execute(
          `UPDATE payments
           SET status = 'expired',
               gateway_raw_status = 'expired'
           WHERE id = ?`,
          [paymentRow.id]
        );
      }
    }

    const updatedRows = await query<PaymentRecord>(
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
      [paymentRow.id]
    );

    return NextResponse.json({
      payment: updatedRows[0],
      gateway_status: updatedRows[0]?.status || paymentRow.status,
    });
  } catch (err: unknown) {
    console.error("POST /api/payments/gateway/status error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui status pembayaran." },
      { status: 500 }
    );
  }
}
