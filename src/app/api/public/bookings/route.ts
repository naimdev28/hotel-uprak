import { NextResponse } from "next/server";
import { getPool } from "@/lib/db";

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const roomId = Number(body?.room_id);
    const checkInDate = String(body?.check_in_date || "").trim();
    const checkOutDate = String(body?.check_out_date || "").trim();
    const guestCount = Number(body?.guest_count || 1);
    const guestName = String(body?.guest_name || "").trim();
    const guestPhone = String(body?.guest_phone || "").trim();
    const guestEmail = String(body?.guest_email || "").trim().toLowerCase();
    const notes = String(body?.notes || "").trim() || null;

    if (!Number.isInteger(roomId) || roomId <= 0) {
      return NextResponse.json(
        { error: "Pilih kamar yang ingin dipesan terlebih dahulu." },
        { status: 400 }
      );
    }

    if (!isIsoDate(checkInDate) || !isIsoDate(checkOutDate)) {
      return NextResponse.json(
        { error: "Tanggal check-in dan check-out wajib diisi dengan benar." },
        { status: 400 }
      );
    }

    const start = new Date(`${checkInDate}T00:00:00Z`);
    const end = new Date(`${checkOutDate}T00:00:00Z`);
    const diffDays = Math.round(
      (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (Number.isNaN(diffDays) || diffDays < 1) {
      return NextResponse.json(
        { error: "Tanggal check-out harus minimal 1 malam setelah check-in." },
        { status: 400 }
      );
    }

    if (!guestName || guestName.length < 2) {
      return NextResponse.json(
        { error: "Nama lengkap tamu wajib diisi." },
        { status: 400 }
      );
    }

    if (!guestPhone || guestPhone.length < 8) {
      return NextResponse.json(
        { error: "Nomor HP aktif wajib diisi dengan benar." },
        { status: 400 }
      );
    }

    if (!guestEmail || !isValidEmail(guestEmail)) {
      return NextResponse.json(
        { error: "Alamat email yang valid wajib diisi." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(guestCount) || guestCount < 1) {
      return NextResponse.json(
        { error: "Jumlah tamu minimal 1 orang." },
        { status: 400 }
      );
    }

    const pool = getPool();
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      // Lock room row to prevent concurrent double booking on the same dates
      const [roomRows] = await conn.execute(
        `SELECT id, room_number, room_type, capacity, price_per_night, status
         FROM rooms
         WHERE id = ?
         LIMIT 1
         FOR UPDATE`,
        [roomId]
      );
      const room = (
        roomRows as {
          id: number;
          room_number: string;
          room_type: string;
          capacity: number;
          price_per_night: number;
          status: string;
        }[]
      )[0];

      if (!room) {
        await conn.rollback();
        return NextResponse.json(
          { error: "Kamar tidak ditemukan." },
          { status: 404 }
        );
      }

      if (room.status === "maintenance") {
        await conn.rollback();
        return NextResponse.json(
          {
            error: `Kamar ${room.room_number} sedang dalam perawatan dan belum dapat dipesan.`,
          },
          { status: 409 }
        );
      }

      if (guestCount > room.capacity) {
        await conn.rollback();
        return NextResponse.json(
          {
            error: `Kapasitas maksimal kamar ${room.room_number} adalah ${room.capacity} tamu.`,
          },
          { status: 400 }
        );
      }

      // Check date overlap against confirmed bookings (checked_in, staff-created reserved, or paid online bookings)
      const [overlapRows] = await conn.execute(
        `SELECT r.id, r.booking_code, r.check_in_date, r.check_out_date
         FROM reservations r
         LEFT JOIN (
           SELECT p1.reservation_id, p1.status
           FROM payments p1
           INNER JOIN (
             SELECT reservation_id, MAX(id) AS max_id
             FROM payments
             GROUP BY reservation_id
           ) latest ON latest.max_id = p1.id
         ) lp ON lp.reservation_id = r.id
         WHERE r.room_id = ?
           AND (
             r.status = 'checked_in'
             OR (
               r.status = 'reserved'
               AND (r.handled_by IS NOT NULL OR lp.status = 'paid')
             )
           )
           AND r.check_in_date < ?
           AND (
             CASE
               WHEN r.check_out_date > r.check_in_date THEN r.check_out_date
               ELSE DATE_ADD(r.check_in_date, INTERVAL 1 DAY)
             END
           ) > ?
         LIMIT 1`,
        [roomId, checkOutDate, checkInDate]
      );

      if ((overlapRows as unknown[]).length > 0) {
        await conn.rollback();
        return NextResponse.json(
          {
            error:
              "Maaf, kamar ini sudah dipesan tamu lain pada tanggal yang dipilih. Silakan ubah tanggal menginap atau pilih kamar lain.",
          },
          { status: 409 }
        );
      }

      const year = new Date().getFullYear();
      let bookingCode = "";
      for (let attempt = 0; attempt < 5; attempt++) {
        const rand = String(Math.floor(1000 + Math.random() * 9000));
        const candidate = `HTL-${year}-${rand}`;
        const [dup] = await conn.execute(
          "SELECT id FROM reservations WHERE booking_code = ? LIMIT 1",
          [candidate]
        );
        if ((dup as unknown[]).length === 0) {
          bookingCode = candidate;
          break;
        }
      }
      if (!bookingCode) {
        bookingCode = `HTL-${year}-${Date.now().toString().slice(-5)}`;
      }

      const totalPrice = Number(room.price_per_night) * diffDays;

      const [insertResult] = await conn.execute(
        `INSERT INTO reservations
          (booking_code, room_id, guest_name, guest_phone, guest_email, guest_id_number, guest_count, check_in_date, check_out_date, nights, total_price, status, notes, handled_by)
         VALUES (?, ?, ?, ?, ?, '-', ?, ?, ?, ?, ?, 'reserved', ?, NULL)`,
        [
          bookingCode,
          roomId,
          guestName,
          guestPhone,
          guestEmail,
          guestCount,
          checkInDate,
          checkOutDate,
          diffDays,
          totalPrice,
          notes,
        ]
      );

      await conn.commit();

      const insertId = (insertResult as { insertId: number }).insertId;

      return NextResponse.json(
        {
          id: insertId,
          booking_code: bookingCode,
          room_id: room.id,
          room_number: room.room_number,
          room_type: room.room_type,
          guest_name: guestName,
          guest_phone: guestPhone,
          guest_email: guestEmail,
          guest_count: guestCount,
          check_in_date: checkInDate,
          check_out_date: checkOutDate,
          nights: diffDays,
          total_price: totalPrice,
          status: "reserved",
          payment_url: `/pembayaran/${encodeURIComponent(bookingCode)}`,
        },
        { status: 201 }
      );
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }
  } catch (err: unknown) {
    console.error("POST /api/public/bookings error:", err);
    return NextResponse.json(
      { error: "Gagal memproses pemesanan. Silakan coba beberapa saat lagi." },
      { status: 500 }
    );
  }
}
