import { NextResponse } from "next/server";
import { getSession, hashPassword } from "@/lib/auth";
import { getPool, query } from "@/lib/db";
import type { UserRecord, UserRole } from "@/lib/types";

const VALID_ROLES: UserRole[] = ["admin", "manajer", "petugas"];

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const users = await query<UserRecord>(
      `SELECT id, name, username, email, role, is_active, created_at
       FROM users
       ORDER BY FIELD(role, 'admin', 'manajer', 'petugas'), name ASC`
    );
    return NextResponse.json({ users });
  } catch {
    return NextResponse.json(
      { error: "Gagal mengambil data pengguna." },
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
    const name = String(body?.name || "").trim();
    const username = String(body?.username || "").trim().toLowerCase();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const role = String(body?.role || "petugas") as UserRole;

    if (!name || !username || !email || password.length < 6) {
      return NextResponse.json(
        { error: "Nama, username, email, dan password (min. 6 karakter) wajib diisi." },
        { status: 400 }
      );
    }

    if (!VALID_ROLES.includes(role)) {
      return NextResponse.json({ error: "Role tidak valid." }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const pool = getPool();
    const [result] = await pool.execute(
      `INSERT INTO users (name, username, email, password_hash, role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [name, username, email, passwordHash, role]
    );

    const insertId = (result as { insertId: number }).insertId;
    return NextResponse.json({ id: insertId }, { status: 201 });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "Username atau email sudah terdaftar." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Gagal menambahkan pengguna." },
      { status: 500 }
    );
  }
}
