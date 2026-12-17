export type UserRole = "admin" | "manajer" | "petugas";

export type RoomType = "Standard" | "Superior" | "Deluxe" | "Suite";
export type RoomStatus = "available" | "occupied" | "cleaning" | "maintenance";
export type ReservationStatus =
  | "reserved"
  | "checked_in"
  | "checked_out"
  | "cancelled";

export type PaymentMethod = "qris" | "bank_transfer";
export type GatewayChannel =
  | "qris"
  | "bca"
  | "bri"
  | "bni"
  | "mandiri"
  | "permata"
  | "cimb";

export type PaymentStatus =
  | "unpaid"
  | "pending_payment"
  | "pending_verification"
  | "paid"
  | "expired"
  | "failed"
  | "rejected";

export type PaymentRecordStatus =
  | "pending_payment"
  | "pending_verification"
  | "paid"
  | "expired"
  | "failed"
  | "rejected";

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
  guest_email?: string | null;
  guest_id_number: string;
  guest_count?: number;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  total_price: number;
  status: ReservationStatus;
  notes: string | null;
  handled_by: number | null;
  handled_by_name: string | null;
  created_at: string;
  payment_id?: number | null;
  payment_status?: PaymentStatus;
  payment_method?: PaymentMethod | null;
  payment_proof_url?: string | null;
}

export interface PaymentSettingsRecord {
  id: number;
  qris_image_url: string | null;
  qris_pathname: string | null;
  qris_merchant_name: string | null;
  qris_notes: string | null;
  is_qris_active: number;
  updated_by: number | null;
  updated_at: string | null;
}

export interface BankAccountRecord {
  id: number;
  bank_name: string;
  account_number: string;
  account_holder: string;
  is_active: number;
  created_by: number | null;
  created_at: string;
  updated_at?: string;
}

export interface PaymentRecord {
  id: number;
  reservation_id: number;
  booking_code: string;
  guest_name: string;
  guest_phone: string;
  room_number: string;
  room_type: RoomType;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  reservation_status: ReservationStatus;
  payment_method: PaymentMethod;
  bank_account_id: number | null;
  bank_name_snapshot: string | null;
  account_number_snapshot: string | null;
  account_holder_snapshot: string | null;
  amount: number;
  payer_name: string | null;
  proof_url: string | null;
  proof_pathname: string | null;
  proof_content_type: string | null;
  status: PaymentRecordStatus;
  gateway_provider?: string | null;
  gateway_order_id?: string | null;
  gateway_transaction_id?: string | null;
  gateway_bank?: GatewayChannel | string | null;
  va_number?: string | null;
  biller_code?: string | null;
  qr_code_url?: string | null;
  qr_string?: string | null;
  expires_at?: string | null;
  paid_at?: string | null;
  gateway_raw_status?: string | null;
  notes: string | null;
  verification_note: string | null;
  verified_by: number | null;
  verified_by_name: string | null;
  verified_at: string | null;
  created_at: string;
}
