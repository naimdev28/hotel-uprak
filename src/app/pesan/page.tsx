import { getDefaultRouteForRole, getSession } from "@/lib/auth";
import { query } from "@/lib/db";
import { getRoomTypeMeta } from "@/lib/room-catalog";
import type { RoomStatus, RoomType } from "@/lib/types";
import type { PublicRoomItem } from "@/components/YeoyuLandingClient";
import { YeoyuBookingClient } from "@/components/YeoyuBookingClient";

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

function isIsoDate(value?: string): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

async function loadInitialRoomsForDates(
  checkIn?: string,
  checkOut?: string
): Promise<PublicRoomItem[]> {
  try {
    const hasDates =
      isIsoDate(checkIn) && isIsoDate(checkOut) && checkOut > checkIn;

    const [rooms, activeBookings] = await Promise.all([
      query<DbRoomRow>(
        `SELECT id, room_number, room_type, floor, capacity, price_per_night, status, description
         FROM rooms
         ORDER BY price_per_night ASC, floor ASC, room_number ASC`
      ),
      query<ActiveBookingRow>(
        `SELECT room_id, check_in_date, check_out_date
         FROM reservations
         WHERE status IN ('reserved', 'checked_in')
         ORDER BY check_in_date ASC`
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

      let hasOverlap = false;
      if (hasDates) {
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

      let availabilityStatus: PublicRoomItem["availability_status"] =
        "available";
      let isBookable = true;

      if (room.status === "maintenance") {
        availabilityStatus = "maintenance";
        isBookable = false;
      } else if (hasDates) {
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
  } catch (err) {
    console.error("Failed loading /pesan rooms:", err);
    return [];
  }
}

export default async function PesanPage({
  searchParams,
}: {
  searchParams: Promise<{
    roomId?: string;
    type?: string;
    checkin?: string;
    checkout?: string;
    guests?: string;
  }>;
}) {
  const sp = await searchParams;
  const roomId = sp.roomId ? Number(sp.roomId) : null;
  const guests = sp.guests ? Number(sp.guests) : 1;

  const [initialRooms, session] = await Promise.all([
    loadInitialRoomsForDates(sp.checkin, sp.checkout),
    getSession(),
  ]);

  const staffHref = session ? getDefaultRouteForRole(session.role) : null;

  return (
    <YeoyuBookingClient
      initialRooms={initialRooms}
      initialRoomId={Number.isInteger(roomId) ? roomId : null}
      initialType={sp.type || "all"}
      initialCheckIn={sp.checkin}
      initialCheckOut={sp.checkout}
      initialGuests={Number.isInteger(guests) && guests > 0 ? guests : 1}
      staffHref={staffHref}
    />
  );
}
