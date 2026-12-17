import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { getSession } from "@/lib/auth";
import { query } from "@/lib/db";

const MAX_FILE_SIZE = 4 * 1024 * 1024; // 4 MB (safe under Vercel 4.5 MB function payload limit)

const ALLOWED_QRIS_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

const ALLOWED_PROOF_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

function sanitizeFilename(name: string): string {
  const base = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
  return base || "file";
}

export async function POST(request: Request) {
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json(
        {
          error:
            "Penyimpanan permanen (Vercel Blob) belum dikonfigurasi. Pastikan BLOB_READ_WRITE_TOKEN tersedia.",
        },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const purpose = String(formData.get("purpose") || "payment_proof").trim();
    const bookingCode = String(formData.get("booking_code") || "")
      .trim()
      .toUpperCase();

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: "File wajib dipilih sebelum diunggah." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "Ukuran file maksimal 4 MB." },
        { status: 400 }
      );
    }

    const session = await getSession();

    if (purpose === "qris") {
      if (!session || session.role !== "admin") {
        return NextResponse.json(
          { error: "Hanya Admin yang dapat mengunggah gambar QRIS hotel." },
          { status: 403 }
        );
      }

      if (!ALLOWED_QRIS_TYPES.has(file.type)) {
        return NextResponse.json(
          { error: "Gambar QRIS harus berformat PNG, JPG, atau WebP." },
          { status: 400 }
        );
      }

      const safeName = sanitizeFilename(file.name);
      const blob = await put(`yeoyu/qris/${Date.now()}-${safeName}`, file, {
        access: "public",
        addRandomSuffix: true,
        contentType: file.type,
      });

      return NextResponse.json(
        {
          url: blob.url,
          pathname: blob.pathname,
          contentType: file.type,
          size: file.size,
        },
        { status: 201 }
      );
    }

    if (purpose === "payment_proof") {
      if (!ALLOWED_PROOF_TYPES.has(file.type)) {
        return NextResponse.json(
          {
            error:
              "Bukti pembayaran harus berupa gambar (JPG, PNG, WebP) atau PDF.",
          },
          { status: 400 }
        );
      }

      const isStaff =
        session && (session.role === "admin" || session.role === "petugas");

      if (!isStaff) {
        if (!bookingCode) {
          return NextResponse.json(
            { error: "Kode booking wajib disertakan untuk mengunggah bukti." },
            { status: 400 }
          );
        }

        const rows = await query<{ id: number; status: string }>(
          "SELECT id, status FROM reservations WHERE UPPER(booking_code) = ? LIMIT 1",
          [bookingCode]
        );
        const reservation = rows[0];
        if (!reservation) {
          return NextResponse.json(
            { error: "Kode booking tidak ditemukan." },
            { status: 404 }
          );
        }
        if (reservation.status === "cancelled") {
          return NextResponse.json(
            { error: "Reservasi yang dibatalkan tidak dapat dibayar." },
            { status: 400 }
          );
        }
      }

      const safeName = sanitizeFilename(file.name);
      const prefix = bookingCode
        ? `yeoyu/payment-proofs/${bookingCode}`
        : "yeoyu/payment-proofs/staff";

      const blob = await put(`${prefix}/${Date.now()}-${safeName}`, file, {
        access: "public",
        addRandomSuffix: true,
        contentType: file.type,
      });

      return NextResponse.json(
        {
          url: blob.url,
          pathname: blob.pathname,
          contentType: file.type,
          size: file.size,
        },
        { status: 201 }
      );
    }

    return NextResponse.json(
      { error: "Jenis unggahan tidak valid." },
      { status: 400 }
    );
  } catch (err: unknown) {
    console.error("Upload error:", err);
    return NextResponse.json(
      { error: "Gagal mengunggah file ke penyimpanan permanen." },
      { status: 500 }
    );
  }
}
