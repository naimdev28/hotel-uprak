import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPool, query } from "@/lib/db";
import type { BankAccountRecord } from "@/lib/types";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  try {
    const bankAccounts = await query<BankAccountRecord>(
      session.role === "admin"
        ? `SELECT id, bank_name, account_number, account_holder, is_active, created_by, created_at, updated_at
           FROM bank_accounts
           ORDER BY is_active DESC, id ASC`
        : `SELECT id, bank_name, account_number, account_holder, is_active, created_by, created_at, updated_at
           FROM bank_accounts
           WHERE is_active = 1
           ORDER BY id ASC`
    );
    return NextResponse.json({ bankAccounts });
  } catch (err: unknown) {
    console.error("GET /api/bank-accounts error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar rekening bank." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const bankName = String(body?.bank_name || "").trim();
    const accountNumber = String(body?.account_number || "").trim();
    const accountHolder = String(body?.account_holder || "").trim();
    const isActive = body?.is_active === false ? 0 : 1;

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
    const [result] = await pool.execute(
      `INSERT INTO bank_accounts (bank_name, account_number, account_holder, is_active, created_by)
       VALUES (?, ?, ?, ?, ?)`,
      [bankName, accountNumber, accountHolder, isActive, session.id]
    );

    const insertId = (result as { insertId: number }).insertId;
    return NextResponse.json({ id: insertId }, { status: 201 });
  } catch (err: unknown) {
    console.error("POST /api/bank-accounts error:", err);
    return NextResponse.json(
      { error: "Gagal menambahkan rekening bank." },
      { status: 500 }
    );
  }
}
