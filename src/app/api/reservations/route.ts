import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPool, query } from "@/lib/db";
import type { ReservationRecord, ReservationStatus } from "@/lib/types";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  try {
    const reservations = await query<ReservationRecord>(
      `SELECT
         r.id,
         r.booking_code,
         r.room_id,
         rm.room_number,
         rm.room_type,
         r.guest_name,
         r.guest_phone,
         r.guest_email,
         r.guest_id_number,
         r.guest_count,
         r.check_in_date,
         r.check_out_date,
         r.nights,
         r.total_price,
         r.status,
         r.notes,
         r.handled_by,
         u.name AS handled_by_name,
         r.created_at,
         p.id AS payment_id,
         COALESCE(p.status, 'unpaid') AS payment_status,
         p.payment_method,
         p.proof_url AS payment_proof_url
       FROM reservations r
       JOIN rooms rm ON rm.id = r.room_id
       LEFT JOIN users u ON u.id = r.handled_by
       LEFT JOIN (
         SELECT p1.id, p1.reservation_id, p1.status, p1.payment_method, p1.proof_url
         FROM payments p1
         INNER JOIN (
           SELECT reservation_id, MAX(id) AS max_id
           FROM payments
           GROUP BY reservation_id
         ) latest ON latest.max_id = p1.id
       ) p ON p.reservation_id = r.id
       ORDER BY r.created_at DESC, r.id DESC`
    );
    return NextResponse.json({ reservations });
  } catch {
    return NextResponse.json(
      { error: "Gagal mengambil data reservasi." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || (session.role !== "petugas" && session.role !== "admin")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const roomId = Number(body?.room_id);
    const guestName = String(body?.guest_name || "").trim();
    const guestPhone = String(body?.guest_phone || "").trim();
    const guestIdNumber = String(body?.guest_id_number || "").trim();
    const checkInDate = String(body?.check_in_date || "").trim();
    const checkOutDate = String(body?.check_out_date || "").trim();
    const notes = String(body?.notes || "").trim() || null;
    const immediateCheckIn = Boolean(body?.immediate_check_in);

    if (
      !roomId ||
      !guestName ||
      !guestPhone ||
      !guestIdNumber ||
      !checkInDate ||
      !checkOutDate
    ) {
      return NextResponse.json(
        { error: "Semua data tamu, kamar, dan tanggal wajib diisi." },
        { status: 400 }
      );
    }

    const start = new Date(`${checkInDate}T00:00:00`);
    const end = new Date(`${checkOutDate}T00:00:00`);
    const diffMs = end.getTime() - start.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

    if (Number.isNaN(diffDays) || diffDays < 0) {
      return NextResponse.json(
        { error: "Tanggal check-out tidak boleh sebelum tanggal check-in." },
        { status: 400 }
      );
    }

    // Mendukung check-out di hari yang sama (day-use / minimal 1 malam)
    const nights = diffDays === 0 ? 1 : diffDays;

    const pool = getPool();
    const [roomRows] = await pool.execute(
      "SELECT id, price_per_night, status FROM rooms WHERE id = ? LIMIT 1",
      [roomId]
    );
    const room = (roomRows as { id: number; price_per_night: number; status: string }[])[0];

    if (!room) {
      return NextResponse.json(
        { error: "Kamar tidak ditemukan." },
        { status: 404 }
      );
    }

    if (immediateCheckIn && room.status !== "available") {
      return NextResponse.json(
        { error: "Kamar sedang tidak tersedia untuk check-in langsung." },
        { status: 409 }
      );
    }

    const year = new Date().getFullYear();
    const randomPart = String(Math.floor(1000 + Math.random() * 9000));
    const bookingCode = `HTL-${year}-${randomPart}`;
    const totalPrice = room.price_per_night * nights;
    const initialStatus: ReservationStatus = immediateCheckIn
      ? "checked_in"
      : "reserved";

    const [result] = await pool.execute(
      `INSERT INTO reservations
        (booking_code, room_id, guest_name, guest_phone, guest_id_number, check_in_date, check_out_date, nights, total_price, status, notes, handled_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bookingCode,
        roomId,
        guestName,
        guestPhone,
        guestIdNumber,
        checkInDate,
        checkOutDate,
        nights,
        totalPrice,
        initialStatus,
        notes,
        session.id,
      ]
    );

    if (immediateCheckIn) {
      await pool.execute("UPDATE rooms SET status = 'occupied' WHERE id = ?", [
        roomId,
      ]);
    }

    const insertId = (result as { insertId: number }).insertId;
    return NextResponse.json(
      { id: insertId, booking_code: bookingCode },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Gagal menyimpan reservasi." },
      { status: 500 }
    );
  }
}
