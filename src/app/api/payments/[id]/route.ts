import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPool, query } from "@/lib/db";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || (session.role !== "petugas" && session.role !== "admin")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const paymentId = Number(id);
  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    return NextResponse.json(
      { error: "ID pembayaran tidak valid." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const nextStatus = String(body?.status || "").trim();
    const verificationNote = body?.verification_note
      ? String(body.verification_note).trim()
      : null;

    if (nextStatus !== "paid" && nextStatus !== "rejected") {
      return NextResponse.json(
        {
          error:
            "Status verifikasi hanya boleh 'paid' (Lunas) atau 'rejected' (Ditolak).",
        },
        { status: 400 }
      );
    }

    if (nextStatus === "rejected" && !verificationNote) {
      return NextResponse.json(
        {
          error:
            "Berikan alasan penolakan agar tamu mengetahui penyebab bukti pembayaran ditolak.",
        },
        { status: 400 }
      );
    }

    const existingRows = await query<{ id: number; status: string }>(
      "SELECT id, status FROM payments WHERE id = ? LIMIT 1",
      [paymentId]
    );
    const existing = existingRows[0];

    if (!existing) {
      return NextResponse.json(
        { error: "Data pembayaran tidak ditemukan." },
        { status: 404 }
      );
    }

    const pool = getPool();
    await pool.execute(
      `UPDATE payments
       SET status = ?,
           verification_note = ?,
           verified_by = ?,
           verified_at = CURRENT_TIMESTAMP,
           paid_at = CASE WHEN ? = 'paid' THEN CURRENT_TIMESTAMP ELSE paid_at END,
           gateway_raw_status = CASE WHEN ? = 'paid' THEN 'verified_paid' ELSE 'rejected' END
       WHERE id = ?`,
      [nextStatus, verificationNote, session.id, nextStatus, nextStatus, paymentId]
    );

    return NextResponse.json({
      ok: true,
      id: paymentId,
      status: nextStatus,
    });
  } catch (err: unknown) {
    console.error("PATCH /api/payments/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui status verifikasi pembayaran." },
      { status: 500 }
    );
  }
}
