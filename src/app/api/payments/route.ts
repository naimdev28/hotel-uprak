import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPool, query } from "@/lib/db";
import type {
  BankAccountRecord,
  PaymentMethod,
  PaymentRecord,
  PaymentSettingsRecord,
} from "@/lib/types";

const VALID_METHODS: PaymentMethod[] = ["qris", "bank_transfer"];

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status")?.trim() || "";
    const methodFilter = searchParams.get("method")?.trim() || "";

    const whereClauses: string[] = [];
    const params: (string | number | boolean | null)[] = [];

    if (
      statusFilter === "pending_payment" ||
      statusFilter === "pending_verification" ||
      statusFilter === "paid" ||
      statusFilter === "expired" ||
      statusFilter === "failed" ||
      statusFilter === "rejected"
    ) {
      whereClauses.push("p.status = ?");
      params.push(statusFilter);
    }

    if (methodFilter === "qris" || methodFilter === "bank_transfer") {
      whereClauses.push("p.payment_method = ?");
      params.push(methodFilter);
    }

    const whereSql =
      whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [payments, summaryRows] = await Promise.all([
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
         ${whereSql}
         ORDER BY
           CASE
             WHEN p.status = 'pending_verification' THEN 0
             WHEN p.status = 'pending_payment' THEN 1
             ELSE 2
           END,
           p.created_at DESC,
           p.id DESC`,
        params
      ),
      query<{
        pending_payment_count: number;
        pending_count: number;
        paid_count: number;
        expired_count: number;
        failed_count: number;
        rejected_count: number;
        total_paid_amount: number;
        total_pending_amount: number;
        qris_paid_amount: number;
        bank_paid_amount: number;
      }>(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'pending_payment' THEN 1 ELSE 0 END), 0) AS pending_payment_count,
           COALESCE(SUM(CASE WHEN status IN ('pending_payment', 'pending_verification') THEN 1 ELSE 0 END), 0) AS pending_count,
           COALESCE(SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_count,
           COALESCE(SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END), 0) AS expired_count,
           COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_count,
           COALESCE(SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END), 0) AS rejected_count,
           COALESCE(SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END), 0) AS total_paid_amount,
           COALESCE(SUM(CASE WHEN status IN ('pending_payment', 'pending_verification') THEN amount ELSE 0 END), 0) AS total_pending_amount,
           COALESCE(SUM(CASE WHEN status = 'paid' AND payment_method = 'qris' THEN amount ELSE 0 END), 0) AS qris_paid_amount,
           COALESCE(SUM(CASE WHEN status = 'paid' AND payment_method = 'bank_transfer' THEN amount ELSE 0 END), 0) AS bank_paid_amount
         FROM payments`
      ),
    ]);

    return NextResponse.json({
      payments,
      summary: summaryRows[0] || {
        pending_payment_count: 0,
        pending_count: 0,
        paid_count: 0,
        expired_count: 0,
        failed_count: 0,
        rejected_count: 0,
        total_paid_amount: 0,
        total_pending_amount: 0,
        qris_paid_amount: 0,
        bank_paid_amount: 0,
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/payments error:", err);
    return NextResponse.json(
      { error: "Gagal mengambil data pembayaran." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const session = await getSession();
    const isStaff =
      session && (session.role === "admin" || session.role === "petugas");

    const reservationIdInput = Number(body?.reservation_id || 0);
    const bookingCodeInput = String(body?.booking_code || "")
      .trim()
      .toUpperCase();
    const paymentMethod = String(body?.payment_method || "") as PaymentMethod;
    const bankAccountId = body?.bank_account_id
      ? Number(body.bank_account_id)
      : null;
    const payerName = body?.payer_name
      ? String(body.payer_name).trim().slice(0, 120)
      : null;
    const proofUrl = String(body?.proof_url || "").trim();
    const proofPathname = body?.proof_pathname
      ? String(body.proof_pathname).trim().slice(0, 255)
      : null;
    const proofContentType = body?.proof_content_type
      ? String(body.proof_content_type).trim().slice(0, 100)
      : null;
    const notes = body?.notes ? String(body.notes).trim() : null;

    if (!VALID_METHODS.includes(paymentMethod)) {
      return NextResponse.json(
        { error: "Pilih metode pembayaran QRIS atau Transfer Bank." },
        { status: 400 }
      );
    }

    if (!proofUrl || !/^https?:\/\//i.test(proofUrl)) {
      return NextResponse.json(
        { error: "Bukti pembayaran wajib diunggah terlebih dahulu." },
        { status: 400 }
      );
    }

    let reservation:
      | { id: number; booking_code: string; total_price: number; status: string }
      | undefined;

    if (isStaff && reservationIdInput > 0) {
      const rows = await query<{
        id: number;
        booking_code: string;
        total_price: number;
        status: string;
      }>(
        "SELECT id, booking_code, total_price, status FROM reservations WHERE id = ? LIMIT 1",
        [reservationIdInput]
      );
      reservation = rows[0];
    } else if (bookingCodeInput) {
      const rows = await query<{
        id: number;
        booking_code: string;
        total_price: number;
        status: string;
      }>(
        "SELECT id, booking_code, total_price, status FROM reservations WHERE UPPER(booking_code) = ? LIMIT 1",
        [bookingCodeInput]
      );
      reservation = rows[0];
    } else {
      return NextResponse.json(
        { error: "Kode booking atau reservasi wajib diisi." },
        { status: 400 }
      );
    }

    if (!reservation) {
      return NextResponse.json(
        { error: "Data reservasi tidak ditemukan." },
        { status: 404 }
      );
    }

    if (reservation.status === "cancelled") {
      return NextResponse.json(
        { error: "Reservasi yang sudah dibatalkan tidak dapat dibayar." },
        { status: 400 }
      );
    }

    // Prevent duplicate payment when already paid or awaiting verification
    const latestRows = await query<{ id: number; status: string }>(
      "SELECT id, status FROM payments WHERE reservation_id = ? ORDER BY id DESC LIMIT 1",
      [reservation.id]
    );
    const latest = latestRows[0];
    if (latest?.status === "paid") {
      return NextResponse.json(
        { error: "Reservasi ini sudah berstatus Lunas." },
        { status: 409 }
      );
    }
    if (latest?.status === "pending_verification") {
      return NextResponse.json(
        {
          error:
            "Bukti pembayaran sebelumnya masih menunggu verifikasi petugas.",
        },
        { status: 409 }
      );
    }

    let bankNameSnapshot: string | null = null;
    let accountNumberSnapshot: string | null = null;
    let accountHolderSnapshot: string | null = null;
    let resolvedBankAccountId: number | null = null;

    if (paymentMethod === "qris") {
      const qrisRows = await query<PaymentSettingsRecord>(
        "SELECT id, qris_image_url, is_qris_active FROM payment_settings WHERE id = 1 LIMIT 1"
      );
      const qris = qrisRows[0];
      if (!qris || !qris.is_qris_active || !qris.qris_image_url) {
        return NextResponse.json(
          {
            error:
              "Metode pembayaran QRIS belum dikonfigurasi atau sedang nonaktif. Hubungi Admin.",
          },
          { status: 400 }
        );
      }
    } else {
      if (!bankAccountId || !Number.isInteger(bankAccountId)) {
        return NextResponse.json(
          { error: "Pilih rekening bank tujuan terlebih dahulu." },
          { status: 400 }
        );
      }
      const bankRows = await query<BankAccountRecord>(
        "SELECT id, bank_name, account_number, account_holder, is_active FROM bank_accounts WHERE id = ? AND is_active = 1 LIMIT 1",
        [bankAccountId]
      );
      const bank = bankRows[0];
      if (!bank) {
        return NextResponse.json(
          {
            error:
              "Rekening bank tujuan tidak ditemukan atau sedang nonaktif.",
          },
          { status: 400 }
        );
      }
      resolvedBankAccountId = bank.id;
      bankNameSnapshot = bank.bank_name;
      accountNumberSnapshot = bank.account_number;
      accountHolderSnapshot = bank.account_holder;
    }

    const pool = getPool();
    const [result] = await pool.execute(
      `INSERT INTO payments
         (reservation_id, payment_method, bank_account_id, bank_name_snapshot, account_number_snapshot, account_holder_snapshot, amount, payer_name, proof_url, proof_pathname, proof_content_type, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_verification', ?)`,
      [
        reservation.id,
        paymentMethod,
        resolvedBankAccountId,
        bankNameSnapshot,
        accountNumberSnapshot,
        accountHolderSnapshot,
        reservation.total_price,
        payerName,
        proofUrl,
        proofPathname,
        proofContentType,
        notes,
      ]
    );

    const insertId = (result as { insertId: number }).insertId;
    return NextResponse.json(
      {
        id: insertId,
        booking_code: reservation.booking_code,
        status: "pending_verification",
        amount: reservation.total_price,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error("POST /api/payments error:", err);
    return NextResponse.json(
      { error: "Gagal mengirim bukti pembayaran." },
      { status: 500 }
    );
  }
}
