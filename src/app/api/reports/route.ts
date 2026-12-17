import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { query } from "@/lib/db";

interface CountRow {
  status: string;
  total: number;
}

interface TypeRevenueRow {
  room_type: string;
  total_bookings: number;
  total_nights: number;
  total_revenue: number;
}

interface SummaryRow {
  total_revenue: number;
  total_bookings: number;
  active_stays: number;
  completed_stays: number;
  reserved_stays: number;
  cancelled_stays: number;
}

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || (session.role !== "manajer" && session.role !== "admin")) {
    return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from")?.trim() || "";
    const to = searchParams.get("to")?.trim() || "";

    const whereClauses: string[] = [];
    const params: (string | number | boolean | null)[] = [];

    if (from) {
      whereClauses.push("r.check_in_date >= ?");
      params.push(from);
    }
    if (to) {
      whereClauses.push("r.check_in_date <= ?");
      params.push(to);
    }

    const whereSql =
      whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const roomCounts = await query<CountRow>(
      "SELECT status, COUNT(*) AS total FROM rooms GROUP BY status"
    );

    const summaryRows = await query<SummaryRow>(
      `SELECT
         COALESCE(SUM(CASE WHEN r.status IN ('checked_in', 'checked_out') THEN r.total_price ELSE 0 END), 0) AS total_revenue,
         COUNT(*) AS total_bookings,
         SUM(CASE WHEN r.status = 'checked_in' THEN 1 ELSE 0 END) AS active_stays,
         SUM(CASE WHEN r.status = 'checked_out' THEN 1 ELSE 0 END) AS completed_stays,
         SUM(CASE WHEN r.status = 'reserved' THEN 1 ELSE 0 END) AS reserved_stays,
         SUM(CASE WHEN r.status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled_stays
       FROM reservations r
       ${whereSql}`,
      params
    );

    const revenueByType = await query<TypeRevenueRow>(
      `SELECT
         rm.room_type,
         COUNT(r.id) AS total_bookings,
         COALESCE(SUM(r.nights), 0) AS total_nights,
         COALESCE(SUM(CASE WHEN r.status IN ('checked_in', 'checked_out') THEN r.total_price ELSE 0 END), 0) AS total_revenue
       FROM rooms rm
       LEFT JOIN reservations r ON r.room_id = rm.id ${whereClauses.length > 0 ? `AND ${whereClauses.join(" AND ")}` : ""}
       GROUP BY rm.room_type
       ORDER BY total_revenue DESC`,
      params
    );

    const recentTransactions = await query(
      `SELECT
         r.id,
         r.booking_code,
         r.guest_name,
         rm.room_number,
         rm.room_type,
         r.check_in_date,
         r.check_out_date,
         r.nights,
         r.total_price,
         r.status,
         u.name AS handled_by_name
       FROM reservations r
       JOIN rooms rm ON rm.id = r.room_id
       LEFT JOIN users u ON u.id = r.handled_by
       ${whereSql}
       ORDER BY r.check_in_date DESC, r.id DESC
       LIMIT 25`,
      params
    );

    const roomMap: Record<string, number> = {
      available: 0,
      occupied: 0,
      cleaning: 0,
      maintenance: 0,
    };
    let totalRooms = 0;
    for (const row of roomCounts) {
      roomMap[row.status] = Number(row.total);
      totalRooms += Number(row.total);
    }

    const occupancyRate =
      totalRooms > 0 ? Math.round((roomMap.occupied / totalRooms) * 100) : 0;

    return NextResponse.json({
      occupancy: {
        totalRooms,
        available: roomMap.available,
        occupied: roomMap.occupied,
        cleaning: roomMap.cleaning,
        maintenance: roomMap.maintenance,
        occupancyRate,
      },
      summary: summaryRows[0] || {
        total_revenue: 0,
        total_bookings: 0,
        active_stays: 0,
        completed_stays: 0,
        reserved_stays: 0,
        cancelled_stays: 0,
      },
      revenueByType,
      recentTransactions,
    });
  } catch {
    return NextResponse.json(
      { error: "Gagal memuat laporan operasional." },
      { status: 500 }
    );
  }
}
