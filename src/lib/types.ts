export type UserRole = "admin" | "manajer" | "petugas";

export type RoomType = "Standard" | "Superior" | "Deluxe" | "Suite";
export type RoomStatus = "available" | "occupied" | "cleaning" | "maintenance";
export type ReservationStatus =
  | "reserved"
  | "checked_in"
  | "checked_out"
  | "cancelled";

export interface SessionUser {
  id: number;
  name: string;
  username: string;
  email: string;
  role: UserRole;
}

export interface UserRecord {
  id: number;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

export interface RoomRecord {
  id: number;
  room_number: string;
  room_type: RoomType;
  floor: number;
  capacity: number;
  price_per_night: number;
  status: RoomStatus;
  description: string | null;
  created_at: string;
  updated_at?: string;
}

export interface ReservationRecord {
  id: number;
  booking_code: string;
  room_id: number;
  room_number: string;
  room_type: RoomType;
  guest_name: string;
  guest_phone: string;
  guest_id_number: string;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  total_price: number;
  status: ReservationStatus;
  notes: string | null;
  handled_by: number | null;
  handled_by_name: string | null;
  created_at: string;
}
