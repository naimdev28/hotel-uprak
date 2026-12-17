import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getRoomTypeMeta } from "@/lib/room-catalog";
import type { RoomStatus, RoomType } from "@/lib/types";

interface DbRoomRow {
  id: number;
  room_number: string;
  room_type: RoomType;
  floor: number;
  capacity: number;
  price_per_night: number;
  status: RoomStatus;
  description: string | null;
}

interface ActiveBookingRow {
  room_id: number;
  check_in_date: string;
  check_out_date: string;
  status: string;
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function addOneDay(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const checkIn = searchParams.get("check_in")?.trim() || "";
    const checkOut = searchParams.get("check_out")?.trim() || "";
    const roomType = searchParams.get("room_type")?.trim() || "";
    const maxPriceParam = searchParams.get("max_price")?.trim() || "";
    const minPriceParam = searchParams.get("min_price")?.trim() || "";
    const guestsParam = searchParams.get("guests")?.trim() || "";

    const hasDateFilter =
      isIsoDate(checkIn) && isIsoDate(checkOut) && checkOut > checkIn;

    const [allRooms, activeBookings] = await Promise.all([
      query<DbRoomRow>(
        `SELECT id, room_number, room_type, floor, capacity, price_per_night, status, description
         FROM rooms
         ORDER BY price_per_night ASC, floor ASC, room_number ASC`
      ),
      query<ActiveBookingRow>(
        `SELECT r.room_id, r.check_in_date, r.check_out_date, r.status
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
         WHERE r.status = 'checked_in'
            OR (
              r.status = 'reserved'
              AND (r.handled_by IS NOT NULL OR lp.status = 'paid')
            )
         ORDER BY r.check_in_date ASC`
      ),
    ]);

    const bookingsByRoom = new Map<number, ActiveBookingRow[]>();
    for (const b of activeBookings) {
      const list = bookingsByRoom.get(b.room_id) || [];
      list.push(b);
      bookingsByRoom.set(b.room_id, list);
    }

    const enriched = allRooms.map((room) => {
      const meta = getRoomTypeMeta(room.room_type);
      const roomBookings = bookingsByRoom.get(room.id) || [];

      let hasOverlap = false;
      if (hasDateFilter) {
        for (const b of roomBookings) {
          const existingOut =
            b.check_out_date > b.check_in_date
              ? b.check_out_date
              : addOneDay(b.check_in_date);
          if (b.check_in_date < checkOut && existingOut > checkIn) {
            hasOverlap = true;
            break;
          }
        }
      }

      let availabilityStatus:
        | "available"
        | "booked"
        | "occupied"
        | "cleaning"
        | "maintenance" = "available";
      let isBookable = true;

      if (room.status === "maintenance") {
        availabilityStatus = "maintenance";
        isBookable = false;
      } else if (hasDateFilter) {
        if (hasOverlap) {
          availabilityStatus = "booked";
          isBookable = false;
        } else {
          availabilityStatus = "available";
          isBookable = true;
        }
      } else if (room.status === "occupied") {
        availabilityStatus = "occupied";
        isBookable = false;
      } else if (room.status === "cleaning") {
        availabilityStatus = "cleaning";
        isBookable = true;
      } else {
        availabilityStatus = "available";
        isBookable = true;
      }

      return {
        id: room.id,
        room_number: room.room_number,
        room_type: room.room_type,
        title: `${meta.title} ${room.room_number}`,
        floor: room.floor,
        capacity: room.capacity,
        price_per_night: Number(room.price_per_night),
        status: room.status,
        availability_status: availabilityStatus,
        is_bookable: isBookable,
        description: room.description || meta.summary,
        image: meta.image,
        area_sqm: meta.areaSqm,
        bed_type: meta.bedType,
        view_label: meta.viewLabel,
        facilities: meta.facilities,
        booked_ranges: roomBookings.map((b) => ({
          check_in_date: b.check_in_date,
          check_out_date:
            b.check_out_date > b.check_in_date
              ? b.check_out_date
              : addOneDay(b.check_in_date),
        })),
      };
    });

    const minPrice = minPriceParam ? Number(minPriceParam) : null;
    const maxPrice = maxPriceParam ? Number(maxPriceParam) : null;
    const guests = guestsParam ? Number(guestsParam) : null;

    const filtered = enriched.filter((r) => {
      if (roomType && roomType !== "all" && r.room_type !== roomType) {
        return false;
      }
      if (minPrice !== null && !Number.isNaN(minPrice) && r.price_per_night < minPrice) {
        return false;
      }
      if (maxPrice !== null && !Number.isNaN(maxPrice) && r.price_per_night > maxPrice) {
        return false;
      }
      if (guests !== null && !Number.isNaN(guests) && guests > 0 && r.capacity < guests) {
        return false;
      }
      return true;
    });

    const prices = allRooms.map((r) => Number(r.price_per_night));
    const availableTypes = Array.from(new Set(allRooms.map((r) => r.room_type)));

    return NextResponse.json({
      rooms: filtered,
      meta: {
        total_rooms: allRooms.length,
        available_count: filtered.filter((r) => r.is_bookable).length,
        min_price: prices.length > 0 ? Math.min(...prices) : 0,
        max_price: prices.length > 0 ? Math.max(...prices) : 0,
        room_types: availableTypes,
        has_date_filter: hasDateFilter,
      },
    });
  } catch (err: unknown) {
    console.error("GET /api/public/rooms error:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar kamar dari database." },
      { status: 500 }
    );
  }
}
