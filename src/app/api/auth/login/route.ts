import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  getDefaultRouteForRole,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import type { UserRole } from "@/lib/types";

interface DbUserRow {
  id: number;
  name: string;
  username: string;
  email: string;
  password_hash: string;
  role: UserRole;
  is_active: number;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const identifier = String(body?.username || "").trim();
    const password = String(body?.password || "");

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Username/email dan password wajib diisi." },
        { status: 400 }
      );
    }

    const rows = await query<DbUserRow>(
      `SELECT id, name, username, email, password_hash, role, is_active
       FROM users
       WHERE username = ? OR email = ?
       LIMIT 1`,
      [identifier, identifier]
    );

    const user = rows[0];
    if (!user) {
      return NextResponse.json(
        { error: "Username atau password tidak sesuai." },
        { status: 401 }
      );
    }

    if (!user.is_active) {
      return NextResponse.json(
        { error: "Akun ini dinonaktifkan. Hubungi Admin." },
        { status: 403 }
      );
    }

    const isValid = await verifyPassword(password, user.password_hash);
    if (!isValid) {
      return NextResponse.json(
        { error: "Username atau password tidak sesuai." },
        { status: 401 }
      );
    }

    const sessionUser = {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
    };

    const token = await signSessionToken(sessionUser);
    const response = NextResponse.json({
      user: sessionUser,
      redirectTo: getDefaultRouteForRole(user.role),
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.message.includes("ECONNREFUSED")
        ? "Tidak dapat terhubung ke database MySQL. Periksa koneksi database lalu coba lagi."
        : "Terjadi kesalahan saat memproses login.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
