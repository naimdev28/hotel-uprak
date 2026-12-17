import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPool } from "@/lib/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const accountId = Number(id);
  if (!Number.isInteger(accountId) || accountId <= 0) {
    return NextResponse.json(
      { error: "ID rekening tidak valid." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const bankName = String(body?.bank_name || "").trim();
    const accountNumber = String(body?.account_number || "").trim();
    const accountHolder = String(body?.account_holder || "").trim();
    const isActive = body?.is_active ? 1 : 0;

    if (!bankName || !accountNumber || !accountHolder) {
      return NextResponse.json(
        {
          error:
            "Nama bank, nomor rekening, dan nama pemilik rekening wajib diisi.",
        },
        { status: 400 }
      );
    }

    const pool = getPool();
    await pool.execute(
      `UPDATE bank_accounts
       SET bank_name = ?, account_number = ?, account_holder = ?, is_active = ?
       WHERE id = ?`,
      [bankName, accountNumber, accountHolder, isActive, accountId]
    );

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    console.error("PATCH /api/bank-accounts/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui rekening bank." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const accountId = Number(id);
  if (!Number.isInteger(accountId) || accountId <= 0) {
    return NextResponse.json(
      { error: "ID rekening tidak valid." },
      { status: 400 }
    );
  }

  try {
    const pool = getPool();
    await pool.execute("DELETE FROM bank_accounts WHERE id = ?", [accountId]);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    console.error("DELETE /api/bank-accounts/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus rekening bank." },
      { status: 500 }
    );
  }
}
