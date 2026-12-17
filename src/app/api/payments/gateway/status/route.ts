import { NextResponse } from "next/server";
import { getPool, query } from "@/lib/db";
import {
  getMidtransConfig,
  getMidtransTransactionStatus,
} from "@/lib/midtrans";
import type { PaymentRecord } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const cfg = getMidtransConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        {
          error: "Payment gateway Midtrans belum dikonfigurasi di server.",
          gatewayConfigured: false,
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const paymentId = Number(body?.payment_id || 0);
    const bookingCode = String(body?.booking_code || "")
      .trim()
      .toUpperCase();

    let paymentRow:
      | {
          id: number;
          amount: number;
          status: string;
          gateway_provider: string | null;
          gateway_order_id: string | null;
        }
      | undefined;

    if (Number.isInteger(paymentId) && paymentId > 0) {
      const rows = await query<{
        id: number;
        amount: number;
        status: string;
        gateway_provider: string | null;
        gateway_order_id: string | null;
      }>(
        "SELECT id, amount, status, gateway_provider, gateway_order_id FROM payments WHERE id = ? LIMIT 1",
        [paymentId]
      );
      paymentRow = rows[0];
    } else if (bookingCode) {
      const rows = await query<{
        id: number;
        amount: number;
        status: string;
        gateway_provider: string | null;
        gateway_order_id: string | null;
      }>(
        `SELECT p.id, p.amount, p.status, p.gateway_provider, p.gateway_order_id
         FROM payments p
         JOIN reservations r ON r.id = p.reservation_id
         WHERE UPPER(r.booking_code) = ?
           AND p.gateway_provider = 'midtrans'
           AND p.gateway_order_id IS NOT NULL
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

    if (!paymentRow || !paymentRow.gateway_order_id) {
      return NextResponse.json(
        { error: "Belum ada transaksi payment gateway untuk booking ini." },
        { status: 404 }
      );
    }

    const remote = await getMidtransTransactionStatus(
      paymentRow.gateway_order_id
    );

    // Backend validation: verify amount matches reservation total stored in DB
    if (
      remote.grossAmount > 0 &&
      remote.grossAmount !== Number(paymentRow.amount)
    ) {
      return NextResponse.json(
        {
          error:
            "Nominal transaksi dari gateway tidak sesuai dengan tagihan sistem.",
        },
        { status: 400 }
      );
    }

    // Never downgrade an already-paid transaction
    const finalStatus =
      paymentRow.status === "paid" ? "paid" : remote.mappedStatus;

    const pool = getPool();
    await pool.execute(
      `UPDATE payments
       SET status = ?,
           gateway_transaction_id = COALESCE(?, gateway_transaction_id),
           gateway_raw_status = ?,
           paid_at = COALESCE(?, paid_at),
           expires_at = COALESCE(?, expires_at)
       WHERE id = ?`,
      [
        finalStatus,
        remote.transactionId,
        remote.transactionStatus,
        finalStatus === "paid"
          ? remote.settlementTime || new Date().toISOString().slice(0, 19).replace("T", " ")
          : null,
        remote.expiryTime,
        paymentRow.id,
      ]
    );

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
      gateway_status: remote.transactionStatus,
    });
  } catch (err: unknown) {
    console.error("POST /api/payments/gateway/status error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memeriksa status transaksi di Midtrans.",
      },
      { status: 500 }
    );
  }
}
