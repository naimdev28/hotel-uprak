import { getDefaultRouteForRole, getSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { getRoomTypeMeta } from "@/lib/room-catalog";
import type { RoomStatus, RoomType } from "@/lib/types";
import {
  YeoyuLandingClient,
  type PublicRoomItem,
} from "@/components/YeoyuLandingClient";

export const dynamic = "force-dynamic";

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
}

function addOneDay(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

async function loadInitialPublicRooms(): Promise<PublicRoomItem[]> {
  try {
    const [rooms, activeBookings] = await Promise.all([
      query<DbRoomRow>(
        `SELECT id, room_number, room_type, floor, capacity, price_per_night, status, description
         FROM rooms
         ORDER BY price_per_night ASC, floor ASC, room_number ASC`
      ),
      query<ActiveBookingRow>(
        `SELECT r.room_id, r.check_in_date, r.check_out_date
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

    return rooms.map((room) => {
      const meta = getRoomTypeMeta(room.room_type);
      const roomBookings = bookingsByRoom.get(room.id) || [];

      const availabilityStatus =
        room.status === "maintenance"
          ? "maintenance"
          : room.status === "occupied"
          ? "occupied"
          : room.status === "cleaning"
          ? "cleaning"
          : "available";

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
        is_bookable:
          room.status === "available" || room.status === "cleaning",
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
  } catch (err) {
    console.error("Failed loading public rooms on /:", err);
    return [];
  }
}

export default async function HomePage() {
  const [initialRooms, session] = await Promise.all([
    loadInitialPublicRooms(),
    getSession(),
  ]);

  const staffHref = session ? getDefaultRouteForRole(session.role) : null;

  return <YeoyuLandingClient initialRooms={initialRooms} staffHref={staffHref} />;
}
