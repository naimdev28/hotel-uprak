import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPool, query } from "@/lib/db";
import type { RoomRecord, RoomStatus, RoomType } from "@/lib/types";

const VALID_TYPES: RoomType[] = ["Standard", "Superior", "Deluxe", "Suite"];
const VALID_STATUSES: RoomStatus[] = [
  "available",
  "occupied",
  "cleaning",
  "maintenance",
];

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Belum login." }, { status: 401 });
  }

  try {
    const rooms = await query<RoomRecord>(
      `SELECT id, room_number, room_type, floor, capacity, price_per_night, status, description, created_at, updated_at
       FROM rooms
       ORDER BY floor ASC, room_number ASC`
    );
    return NextResponse.json({ rooms });
  } catch {
    return NextResponse.json(
      { error: "Gagal mengambil data kamar." },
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
    const roomNumber = String(body?.room_number || "").trim();
    const roomType = String(body?.room_type || "Standard") as RoomType;
    const floor = Number(body?.floor || 1);
    const capacity = Number(body?.capacity || 2);
    const pricePerNight = Number(body?.price_per_night || 0);
    const status = String(body?.status || "available") as RoomStatus;
    const description = String(body?.description || "").trim() || null;

    if (
      !roomNumber ||
      !VALID_TYPES.includes(roomType) ||
      !VALID_STATUSES.includes(status) ||
      pricePerNight <= 0 ||
      floor < 1 ||
      capacity < 1
    ) {
      return NextResponse.json(
        { error: "Data kamar tidak lengkap atau tidak valid." },
        { status: 400 }
      );
    }

    const pool = getPool();
    const [result] = await pool.execute(
      `INSERT INTO rooms (room_number, room_type, floor, capacity, price_per_night, status, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [roomNumber, roomType, floor, capacity, pricePerNight, status, description]
    );

    const insertId = (result as { insertId: number }).insertId;
    return NextResponse.json({ id: insertId }, { status: 201 });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "Nomor kamar sudah terdaftar." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Gagal menambahkan kamar." },
      { status: 500 }
    );
  }
}
