import { NextResponse } from "next/server";
import { getPool, query } from "@/lib/db";
import {
  formatSqlTimestamp,
  getMidtransConfig,
  mapMidtransStatus,
  verifyMidtransWebhookSignature,
} from "@/lib/midtrans";

export async function POST(request: Request) {
  try {
    const cfg = getMidtransConfig();
    if (!cfg.configured) {
      return NextResponse.json(
        { error: "Midtrans webhook belum dikonfigurasi." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const orderId = String(body?.order_id || "").trim();
    const statusCode = String(body?.status_code || "").trim();
    const grossAmountRaw = String(body?.gross_amount || "").trim();
    const signatureKey = String(body?.signature_key || "").trim();
    const transactionId = body?.transaction_id
      ? String(body.transaction_id).trim()
      : null;
    const transactionStatus = String(body?.transaction_status || "").trim();
    const fraudStatus = body?.fraud_status
      ? String(body.fraud_status).trim()
      : null;
    const settlementTime = formatSqlTimestamp(body?.settlement_time);
    const expiryTime = formatSqlTimestamp(body?.expiry_time);

    if (!orderId || !statusCode || !grossAmountRaw || !signatureKey) {
      return NextResponse.json(
        { error: "Payload notifikasi Midtrans tidak lengkap." },
        { status: 400 }
      );
    }

    // 1. Cryptographic SHA-512 signature validation (prevents forged webhook requests)
    const isValidSig = verifyMidtransWebhookSignature({
      order_id: orderId,
      status_code: statusCode,
      gross_amount: grossAmountRaw,
      signature_key: signatureKey,
    });

    if (!isValidSig) {
      return NextResponse.json(
        { error: "Signature webhook tidak valid." },
        { status: 403 }
      );
    }

    // 2. Look up matching payment record by gateway_order_id
    const rows = await query<{
      id: number;
      amount: number;
      status: string;
    }>(
      "SELECT id, amount, status FROM payments WHERE gateway_order_id = ? LIMIT 1",
      [orderId]
    );
    const payment = rows[0];

    if (!payment) {
      return NextResponse.json(
        { error: "Transaksi tidak ditemukan." },
        { status: 404 }
      );
    }

    // 3. Validate transaction amount matches DB bill
    const receivedAmount = Math.round(Number(grossAmountRaw));
    if (Number.isNaN(receivedAmount) || receivedAmount !== Number(payment.amount)) {
      return NextResponse.json(
        { error: "Nominal pembayaran tidak sesuai dengan tagihan reservasi." },
        { status: 400 }
      );
    }

    // 4. Map verified Midtrans status (never downgrade an already-paid payment)
    const mappedStatus = mapMidtransStatus(transactionStatus, fraudStatus);
    const nextStatus = payment.status === "paid" ? "paid" : mappedStatus;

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
        nextStatus,
        transactionId,
        transactionStatus || null,
        nextStatus === "paid"
          ? settlementTime ||
            new Date().toISOString().slice(0, 19).replace("T", " ")
          : null,
        expiryTime,
        payment.id,
      ]
    );

    return NextResponse.json({
      ok: true,
      order_id: orderId,
      status: nextStatus,
    });
  } catch (err: unknown) {
    console.error("POST /api/payments/midtrans/webhook error:", err);
    return NextResponse.json(
      { error: "Gagal memproses webhook Midtrans." },
      { status: 500 }
    );
  }
}
