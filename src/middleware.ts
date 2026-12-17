import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { jwtVerify } from "jose";

const SESSION_COOKIE_NAME = "hotel_uprak_session";

function getSecretKey(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "hotel-uprak-local-secret-key-ganti-di-produksi-2026";
  return new TextEncoder().encode(secret);
}

function defaultHome(role: string): string {
  if (role === "admin") return "/admin";
  if (role === "manajer") return "/manajer";
  return "/petugas";
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  let role: string | null = null;

  if (token) {
    try {
      const { payload } = await jwtVerify(token, getSecretKey());
      if (typeof payload.role === "string") {
        role = payload.role;
      }
    } catch {
      role = null;
    }
  }

  if (pathname === "/login") {
    if (role) {
      return NextResponse.redirect(new URL(defaultHome(role), request.url));
    }
    return NextResponse.next();
  }

  if (!role) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (pathname === "/") {
    return NextResponse.redirect(new URL(defaultHome(role), request.url));
  }

  if (pathname.startsWith("/admin") && role !== "admin") {
    return NextResponse.redirect(new URL(defaultHome(role), request.url));
  }

  if (pathname.startsWith("/manajer") && role !== "manajer") {
    return NextResponse.redirect(new URL(defaultHome(role), request.url));
  }

  if (pathname.startsWith("/petugas") && role !== "petugas") {
    return NextResponse.redirect(new URL(defaultHome(role), request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/admin/:path*", "/manajer/:path*", "/petugas/:path*"],
};
