import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPool } from "@/lib/db";
import type { ReservationStatus } from "@/lib/types";

const VALID_STATUSES: ReservationStatus[] = [
  "reserved",
  "checked_in",
  "checked_out",
  "cancelled",
];

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || (session.role !== "petugas" && session.role !== "admin")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const reservationId = Number(id);
  if (!Number.isInteger(reservationId) || reservationId <= 0) {
    return NextResponse.json(
      { error: "ID reservasi tidak valid." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json();
    const nextStatus = String(body?.status || "") as ReservationStatus;

    if (!VALID_STATUSES.includes(nextStatus)) {
      return NextResponse.json(
        { error: "Status reservasi tidak valid." },
        { status: 400 }
      );
    }

    const pool = getPool();
    const [rows] = await pool.execute(
      "SELECT id, room_id, status, handled_by FROM reservations WHERE id = ? LIMIT 1",
      [reservationId]
    );
    const existing = (
      rows as {
        id: number;
        room_id: number;
        status: ReservationStatus;
        handled_by: number | null;
      }[]
    )[0];

    if (!existing) {
      return NextResponse.json(
        { error: "Reservasi tidak ditemukan." },
        { status: 404 }
      );
    }

    // Online guest bookings (handled_by IS NULL) MUST be paid before Check-In
    if (nextStatus === "checked_in" && existing.handled_by === null) {
      const [payRows] = await pool.execute(
        `SELECT status
         FROM payments
         WHERE reservation_id = ?
         ORDER BY id DESC
         LIMIT 1`,
        [reservationId]
      );
      const latestPay = (payRows as { status: string }[])[0];
      if (!latestPay || latestPay.status !== "paid") {
        return NextResponse.json(
          {
            error:
              "Tamu belum menyelesaikan pembayaran. Check-in hanya dapat diproses setelah pembayaran berstatus Lunas.",
          },
          { status: 409 }
        );
      }
    }

    await pool.execute(
      "UPDATE reservations SET status = ?, handled_by = ? WHERE id = ?",
      [nextStatus, session.id, reservationId]
    );

    if (nextStatus === "checked_in") {
      await pool.execute("UPDATE rooms SET status = 'occupied' WHERE id = ?", [
        existing.room_id,
      ]);
    } else if (nextStatus === "checked_out") {
      await pool.execute("UPDATE rooms SET status = 'cleaning' WHERE id = ?", [
        existing.room_id,
      ]);
    } else if (nextStatus === "cancelled" && existing.status === "checked_in") {
      await pool.execute("UPDATE rooms SET status = 'available' WHERE id = ?", [
        existing.room_id,
      ]);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Gagal memperbarui status reservasi." },
      { status: 500 }
    );
  }
}
