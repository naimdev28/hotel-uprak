import { NextResponse } from "next/server";
import { getSession, hashPassword } from "@/lib/auth";
import { getPool } from "@/lib/db";
import type { UserRole } from "@/lib/types";

const VALID_ROLES: UserRole[] = ["admin", "manajer", "petugas"];

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "admin") {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "ID pengguna tidak valid." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const name = String(body?.name || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const role = String(body?.role || "") as UserRole;
    const isActive = body?.is_active ? 1 : 0;
    const newPassword = String(body?.password || "");

    if (!name || !email || !VALID_ROLES.includes(role)) {
      return NextResponse.json(
        { error: "Nama, email, dan role wajib diisi dengan benar." },
        { status: 400 }
      );
    }

    if (userId === session.id && !isActive) {
      return NextResponse.json(
        { error: "Anda tidak dapat menonaktifkan akun yang sedang dipakai." },
        { status: 400 }
      );
    }

    const pool = getPool();
    if (newPassword) {
      if (newPassword.length < 6) {
        return NextResponse.json(
          { error: "Password baru minimal 6 karakter." },
          { status: 400 }
        );
      }
      const passwordHash = await hashPassword(newPassword);
      await pool.execute(
        `UPDATE users SET name = ?, email = ?, role = ?, is_active = ?, password_hash = ? WHERE id = ?`,
        [name, email, role, isActive, passwordHash, userId]
      );
    } else {
      await pool.execute(
        `UPDATE users SET name = ?, email = ?, role = ?, is_active = ? WHERE id = ?`,
        [name, email, role, isActive, userId]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "Email sudah digunakan pengguna lain." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Gagal memperbarui data pengguna." },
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
  const userId = Number(id);
  if (userId === session.id) {
    return NextResponse.json(
      { error: "Anda tidak dapat menghapus akun sendiri." },
      { status: 400 }
    );
  }

  try {
    const pool = getPool();
    await pool.execute("DELETE FROM users WHERE id = ?", [userId]);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Gagal menghapus pengguna." },
      { status: 500 }
    );
  }
}
