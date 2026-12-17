import { NextResponse } from "next/server";
import { del } from "@vercel/blob";
import { getSession } from "@/lib/auth";
import { getPool, query } from "@/lib/db";
import { getMidtransConfig } from "@/lib/midtrans";
import type { BankAccountRecord, PaymentSettingsRecord } from "@/lib/types";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get("activeOnly") === "1";
    const session = await getSession();
    const isAdmin = session?.role === "admin";

    const settingsRows = await query<PaymentSettingsRecord>(
      `SELECT id, qris_image_url, qris_pathname, qris_merchant_name, qris_notes, is_qris_active, updated_by, updated_at
       FROM payment_settings
       WHERE id = 1
       LIMIT 1`
    );

    const rawQris = settingsRows[0] || null;
    const qris =
      activeOnly || !isAdmin
        ? rawQris && rawQris.is_qris_active && rawQris.qris_image_url
          ? rawQris
          : null
        : rawQris;

    const bankAccounts = await query<BankAccountRecord>(
      activeOnly || !isAdmin
        ? `SELECT id, bank_name, account_number, account_holder, is_active, created_by, created_at, updated_at
           FROM bank_accounts
           WHERE is_active = 1
           ORDER BY id ASC`
        : `SELECT id, bank_name, account_number, account_holder, is_active, created_by, created_at, updated_at
           FROM bank_accounts
           ORDER BY is_active DESC, id ASC`
    );

    const midtrans = getMidtransConfig();

    return NextResponse.json({
      qris,
      bankAccounts,
      gateway: {
        provider: "midtrans",
        configured: midtrans.configured,
        mode: midtrans.mode,
        merchantName: midtrans.merchantName,
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/payment-settings error:", err);
    return NextResponse.json(
      { error: "Gagal memuat pengaturan pembayaran." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const qrisImageUrl = body?.qris_image_url
      ? String(body.qris_image_url).trim()
      : null;
    const qrisPathname = body?.qris_pathname
      ? String(body.qris_pathname).trim()
      : null;
    const qrisMerchantName = body?.qris_merchant_name
      ? String(body.qris_merchant_name).trim()
      : null;
    const qrisNotes = body?.qris_notes ? String(body.qris_notes).trim() : null;
    const isQrisActive = qrisImageUrl && body?.is_qris_active !== false ? 1 : 0;

    if (body?.is_qris_active === true && !qrisImageUrl) {
      return NextResponse.json(
        {
          error:
            "Unggah gambar QRIS asli hotel terlebih dahulu sebelum mengaktifkan metode QRIS.",
        },
        { status: 400 }
      );
    }

    // Check previous QRIS blob so we can clean up replaced blob cleanly if different
    const existingRows = await query<{ qris_image_url: string | null }>(
      "SELECT qris_image_url FROM payment_settings WHERE id = 1 LIMIT 1"
    );
    const oldUrl = existingRows[0]?.qris_image_url || null;

    const pool = getPool();
    await pool.execute(
      `INSERT INTO payment_settings
         (id, qris_image_url, qris_pathname, qris_merchant_name, qris_notes, is_qris_active, updated_by)
       VALUES (1, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         qris_image_url = VALUES(qris_image_url),
         qris_pathname = VALUES(qris_pathname),
         qris_merchant_name = VALUES(qris_merchant_name),
         qris_notes = VALUES(qris_notes),
         is_qris_active = VALUES(is_qris_active),
         updated_by = VALUES(updated_by)`,
      [
        qrisImageUrl,
        qrisPathname,
        qrisMerchantName,
        qrisNotes,
        isQrisActive,
        session.id,
      ]
    );

    if (
      oldUrl &&
      oldUrl !== qrisImageUrl &&
      oldUrl.includes("blob.vercel-storage.com") &&
      process.env.BLOB_READ_WRITE_TOKEN
    ) {
      try {
        await del(oldUrl);
      } catch {
        // ignore cleanup failures
      }
    }

    const updated = await query<PaymentSettingsRecord>(
      `SELECT id, qris_image_url, qris_pathname, qris_merchant_name, qris_notes, is_qris_active, updated_by, updated_at
       FROM payment_settings
       WHERE id = 1
       LIMIT 1`
    );

    return NextResponse.json({ qris: updated[0] || null });
  } catch (err: unknown) {
    console.error("PUT /api/payment-settings error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan QRIS." },
      { status: 500 }
    );
  }
}
