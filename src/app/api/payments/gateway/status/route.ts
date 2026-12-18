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

    if (!["check", "submit_proof", "pay", "expire", "fail"].includes(action)) {
      return NextResponse.json(
        { error: "Aksi pembayaran tidak valid." },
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

    if (action === "submit_proof") {
      const proofUrl = String(body?.proof_url || "").trim();
      const proofPathname = body?.proof_pathname
        ? String(body.proof_pathname).trim()
        : null;
      const proofContentType = body?.proof_content_type
        ? String(body.proof_content_type).trim()
        : null;
      const payerName = body?.payer_name
        ? String(body.payer_name).trim()
        : null;
      const notes = body?.notes ? String(body.notes).trim() : null;

      if (!proofUrl) {
        return NextResponse.json(
          { error: "Bukti pembayaran wajib diunggah terlebih dahulu." },
          { status: 400 }
        );
      }

      if (paymentRow.status === "paid") {
        return NextResponse.json(
          { error: "Transaksi ini sudah berstatus Lunas." },
          { status: 409 }
        );
      }

      if (
        paymentRow.status !== "pending_payment" &&
        paymentRow.status !== "rejected"
      ) {
        return NextResponse.json(
          {
            error:
              "Transaksi ini sudah tidak aktif. Silakan pilih metode pembayaran kembali.",
          },
          { status: 409 }
        );
      }

      await pool.execute(
        `UPDATE payments
         SET proof_url = ?,
             proof_pathname = ?,
             proof_content_type = ?,
             payer_name = COALESCE(?, payer_name),
             notes = ?,
             status = 'pending_verification',
             gateway_raw_status = 'proof_uploaded'
         WHERE id = ?`,
        [
          proofUrl,
          proofPathname,
          proofContentType,
          payerName,
          notes,
          paymentRow.id,
        ]
      );
    } else if (action === "pay") {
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
        // Guard against race condition: ensure no other paid/checked-in booking took this room & dates
        const [resRows] = await pool.execute(
          `SELECT id, room_id, check_in_date, check_out_date
           FROM reservations
           WHERE id = ?
           LIMIT 1`,
          [paymentRow.reservation_id]
        );
        const targetRes = (
          resRows as {
            id: number;
            room_id: number;
            check_in_date: string;
            check_out_date: string;
          }[]
        )[0];

        if (targetRes) {
          const [conflictRows] = await pool.execute(
            `SELECT r.id
             FROM reservations r
             LEFT JOIN (
               SELECT p1.reservation_id, p1.status
               FROM payments p1
               INNER JOIN (
                 SELECT reservation_id, MAX(id) AS max_id
                 FROM payments
                 GROUP BY reservation_id
               ) latest ON latest.max_id = p1.id
             ) lp ON lp.reservation_id = r.id
             WHERE r.id <> ?
               AND r.room_id = ?
               AND (
                 r.status = 'checked_in'
                 OR (
                   r.status = 'reserved'
                   AND (r.handled_by IS NOT NULL OR lp.status = 'paid')
                 )
               )
               AND r.check_in_date < ?
               AND (
                 CASE
                   WHEN r.check_out_date > r.check_in_date THEN r.check_out_date
                   ELSE DATE_ADD(r.check_in_date, INTERVAL 1 DAY)
                 END
               ) > ?
             LIMIT 1`,
            [
              targetRes.id,
              targetRes.room_id,
              targetRes.check_out_date,
              targetRes.check_in_date,
            ]
          );

          if ((conflictRows as unknown[]).length > 0) {
            return NextResponse.json(
              {
                error:
                  "Maaf, kamar ini baru saja dibayar tamu lain pada tanggal yang sama. Silakan pilih kamar lain.",
              },
              { status: 409 }
            );
          }
        }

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
