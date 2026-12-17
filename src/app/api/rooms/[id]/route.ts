import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getPool } from "@/lib/db";
import type { RoomStatus, RoomType } from "@/lib/types";

const VALID_TYPES: RoomType[] = ["Standard", "Superior", "Deluxe", "Suite"];
const VALID_STATUSES: RoomStatus[] = [
  "available",
  "occupied",
  "cleaning",
  "maintenance",
];

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || (session.role !== "admin" && session.role !== "petugas")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const { id } = await context.params;
  const roomId = Number(id);
  if (!Number.isInteger(roomId) || roomId <= 0) {
    return NextResponse.json({ error: "ID kamar tidak valid." }, { status: 400 });
  }

  try {
    const body = await request.json();
    const pool = getPool();

    // Petugas hanya boleh memperbarui status kamar (misal selesai dibersihkan -> available)
    if (session.role === "petugas") {
      const status = String(body?.status || "") as RoomStatus;
      if (!VALID_STATUSES.includes(status)) {
        return NextResponse.json(
          { error: "Status kamar tidak valid." },
          { status: 400 }
        );
      }
      await pool.execute("UPDATE rooms SET status = ? WHERE id = ?", [
        status,
        roomId,
      ]);
      return NextResponse.json({ ok: true });
    }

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
      pricePerNight <= 0
    ) {
      return NextResponse.json(
        { error: "Data kamar tidak valid." },
        { status: 400 }
      );
    }

    await pool.execute(
      `UPDATE rooms
       SET room_number = ?, room_type = ?, floor = ?, capacity = ?, price_per_night = ?, status = ?, description = ?
       WHERE id = ?`,
      [
        roomNumber,
        roomType,
        floor,
        capacity,
        pricePerNight,
        status,
        description,
        roomId,
      ]
    );

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "Nomor kamar sudah digunakan." },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Gagal memperbarui kamar." },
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
  const roomId = Number(id);

  try {
    const pool = getPool();
    await pool.execute("DELETE FROM rooms WHERE id = ?", [roomId]);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "ER_ROW_IS_REFERENCED_2") {
      return NextResponse.json(
        {
          error:
            "Kamar tidak dapat dihapus karena sudah memiliki riwayat reservasi.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: "Gagal menghapus kamar." },
      { status: 500 }
    );
  }
}
