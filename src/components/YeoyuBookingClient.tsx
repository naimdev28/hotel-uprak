"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Users,
} from "lucide-react";
import { formatDateId, formatRupiah } from "@/lib/format";
import type { PublicRoomItem } from "./YeoyuLandingClient";

function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return todayIso(days);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function computeNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0;
  const start = new Date(`${checkIn}T00:00:00Z`);
  const end = new Date(`${checkOut}T00:00:00Z`);
  const diff = Math.round(
    (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
  );
  return Number.isNaN(diff) || diff < 1 ? 0 : diff;
}

export function BookingStepper({ currentStep }: { currentStep: 1 | 2 | 3 | 4 }) {
  const steps = [
    { num: 1, label: "Pilih Kamar" },
    { num: 2, label: "Data Tamu" },
    { num: 3, label: "Pembayaran" },
    { num: 4, label: "E-Voucher" },
  ];

  return (
    <nav
      aria-label="Tahapan reservasi"
      className="no-print bg-white border border-[#E5E2DA] rounded-[6px] px-4 sm:px-6 py-3.5 shadow-sm"
    >
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {steps.map((step) => {
          const isDone = step.num < currentStep;
          const isCurrent = step.num === currentStep;
          return (
            <li key={step.num} className="flex items-center gap-2.5">
              <span
                className={`w-6 h-6 rounded-full text-xs font-mono-code font-semibold flex items-center justify-center shrink-0 transition-colors ${
                  isDone
                    ? "bg-[var(--teal)] text-white"
                    : isCurrent
                    ? "bg-[var(--slate)] text-white"
                    : "bg-[#F0EFEA] text-[#718096] border border-[#DFDDD6]"
                }`}
              >
                {isDone ? (
                  <Check aria-hidden="true" className="w-3.5 h-3.5" />
                ) : (
                  step.num
                )}
              </span>
              <span
                className={`text-xs font-semibold truncate ${
                  isCurrent
                    ? "text-[var(--slate)]"
                    : isDone
                    ? "text-[#175e5b]"
                    : "text-[#718096]"
                }`}
              >
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function YeoyuBookingClient({
  initialRooms,
  initialRoomId,
  initialType,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
  staffHref,
}: {
  initialRooms: PublicRoomItem[];
  initialRoomId?: number | null;
  initialType?: string;
  initialCheckIn?: string;
  initialCheckOut?: string;
  initialGuests?: number;
  staffHref: string | null;
}) {
  const router = useRouter();
  const minToday = useMemo(() => todayIso(0), []);

  const defaultCheckIn =
    initialCheckIn && /^\d{4}-\d{2}-\d{2}$/.test(initialCheckIn)
      ? initialCheckIn
      : todayIso(0);
  const defaultCheckOut =
    initialCheckOut &&
    /^\d{4}-\d{2}-\d{2}$/.test(initialCheckOut) &&
    initialCheckOut > defaultCheckIn
      ? initialCheckOut
      : addDaysIso(defaultCheckIn, 1);

  const [rooms, setRooms] = useState<PublicRoomItem[]>(initialRooms);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const [guests, setGuests] = useState(
    initialGuests && initialGuests >= 1 ? initialGuests : 1
  );

  const pickInitialRoomId = useCallback(
    (list: PublicRoomItem[]): number | null => {
      if (initialRoomId) {
        const exact = list.find((r) => r.id === initialRoomId);
        if (exact) return exact.id;
      }
      if (initialType && initialType !== "all") {
        const byType =
          list.find(
            (r) =>
              r.room_type.toLowerCase() === initialType.toLowerCase() &&
              r.is_bookable
          ) ||
          list.find(
            (r) => r.room_type.toLowerCase() === initialType.toLowerCase()
          );
        if (byType) return byType.id;
      }
      const firstAvail = list.find((r) => r.is_bookable) || list[0];
      return firstAvail ? firstAvail.id : null;
    },
    [initialRoomId, initialType]
  );

  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(() =>
    pickInitialRoomId(initialRooms)
  );

  // Guest info
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [agreedPolicy, setAgreedPolicy] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLiveRooms = useCallback(async (ci: string, co: string) => {
    if (!ci || !co || co <= ci) return;
    setLoadingRooms(true);
    try {
      const qs = new URLSearchParams({ check_in: ci, check_out: co });
      const res = await fetch(`/api/public/rooms?${qs.toString()}`, {
        cache: "no-store",
      });
      const payload = await res.json();
      if (res.ok && Array.isArray(payload.rooms)) {
        setRooms(payload.rooms);
      }
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveRooms(checkIn, checkOut);
  }, [checkIn, checkOut, fetchLiveRooms]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || null,
    [rooms, selectedRoomId]
  );

  // Count how many rooms of each room_type are available on the chosen dates
  const availableCountByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rooms) {
      if (r.is_bookable) {
        map.set(r.room_type, (map.get(r.room_type) || 0) + 1);
      }
    }
    return map;
  }, [rooms]);

  // Clamp guest count when switching to a smaller-capacity room
  useEffect(() => {
    if (selectedRoom && guests > selectedRoom.capacity) {
      setGuests(selectedRoom.capacity);
    }
  }, [selectedRoom, guests]);

  const nights = computeNights(checkIn, checkOut);
  const totalPrice = selectedRoom ? selectedRoom.price_per_night * nights : 0;
  const maxGuestsForSelected = selectedRoom?.capacity || 4;
  const selectedTypeRemaining = selectedRoom
    ? availableCountByType.get(selectedRoom.room_type) || 0
    : 0;

  function handleCheckInChange(nextIn: string) {
    setCheckIn(nextIn);
    if (nextIn && (!checkOut || checkOut <= nextIn)) {
      setCheckOut(addDaysIso(nextIn, 1));
    }
  }

  async function handleSubmitReservation(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedRoom) {
      setError("Pilih kamar terlebih dahulu.");
      return;
    }
    if (!selectedRoom.is_bookable) {
      setError(
        `Kamar ${selectedRoom.room_number} tidak tersedia pada tanggal yang dipilih. Pilih kamar lain atau ubah tanggal menginap.`
      );
      return;
    }
    if (nights < 1) {
      setError("Tanggal check-out minimal 1 malam setelah tanggal check-in.");
      return;
    }
    if (!agreedPolicy) {
      setError("Setujui kebijakan menginap Hotel Yeoyu terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/public/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room_id: selectedRoom.id,
          check_in_date: checkIn,
          check_out_date: checkOut,
          guest_count: guests,
          guest_name: guestName.trim(),
          guest_phone: guestPhone.trim(),
          guest_email: guestEmail.trim(),
          notes: notes.trim() || null,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Gagal membuat reservasi.");
      }

      if (payload.booking_code) {
        try {
          localStorage.setItem("yeoyu_recent_booking", payload.booking_code);
        } catch {
          // ignore
        }
      }

      router.push(
        payload.payment_url ||
          `/pembayaran/${encodeURIComponent(payload.booking_code)}`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses reservasi."
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[var(--ink-primary)] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E5E2DA]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-baseline gap-2.5 text-[var(--slate)]"
          >
            <span className="font-brand text-[28px] leading-none tracking-[0.06em]">
              Yeoyu
            </span>
            <span className="hidden sm:inline text-[10px] uppercase tracking-[0.2em] text-[#6B7678]">
              Reservasi Tamu
            </span>
          </Link>

          <div className="flex items-center gap-4 text-xs">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 font-medium text-[#5A676A] hover:text-[var(--slate)] transition-colors"
            >
              <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
              <span>Kembali ke Beranda</span>
            </Link>
            <Link
              href="/pembayaran"
              className="hidden sm:inline font-medium text-[#5A676A] hover:text-[var(--slate)] transition-colors"
            >
              Cek Pesanan
            </Link>
            <Link
              href={staffHref || "/login"}
              className="hidden sm:inline font-medium text-[#5A676A] hover:text-[var(--slate)] transition-colors"
            >
              {staffHref ? "Dashboard Staf" : "Login Staf"}
            </Link>
          </div>
        </div>
      </header>

      {/* Compact Editorial Hero Header */}
      <section className="bg-[var(--slate)] text-white pt-10 pb-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 space-y-2">
          <h1 className="font-brand text-4xl sm:text-5xl leading-tight text-white">
            Lengkapi Reservasi Anda
          </h1>
          <p className="text-sm text-[#C7D7D8] max-w-xl">
            Pilih kamar yang tersedia secara real-time, atur jadwal menginap,
            lalu isi data tamu untuk langsung melanjutkan ke pembayaran tanpa
            login.
          </p>
        </div>
      </section>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 -mt-8 pb-16 space-y-8">
        {/* 4-Step Progress Stepper */}
        <BookingStepper
          currentStep={guestName.trim().length > 0 ? 2 : 1}
        />

        {error && (
          <div
            role="alert"
            className="animate-panel-in flex items-start gap-2.5 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-4 py-3 text-sm text-[#9b2c2c]"
          >
            <AlertCircle
              aria-hidden="true"
              className="w-4 h-4 mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        {/* Two-Column Split: Left Room Picker & Guest Form | Right Sticky Summary */}
        <form
          onSubmit={handleSubmitReservation}
          className="grid lg:grid-cols-12 gap-8 items-start"
        >
          {/* LEFT COLUMN */}
          <div className="lg:col-span-8 space-y-6">
            {/* Step 1: Selectable Room Thumbnail Radio Cards + Dates */}
            <section className="bg-white border border-[#E5E2DA] rounded-[6px] p-5 sm:p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E2DA] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[var(--slate)] text-white text-xs font-mono-code font-semibold flex items-center justify-center">
                    1
                  </span>
                  <h2 className="text-base font-bold text-[var(--slate)]">
                    Pilih Kamar &amp; Jadwal Menginap
                  </h2>
                </div>
                <span className="text-xs text-[#6B7678]">
                  {loadingRooms
                    ? "Memeriksa ketersediaan..."
                    : `${rooms.filter((r) => r.is_bookable).length} dari ${rooms.length} kamar tersedia`}
                </span>
              </div>

              {/* 2-Column Selectable Thumbnail Radio-Card Grid */}
              {rooms.length === 0 ? (
                <div className="rounded-[6px] border border-dashed border-[#D8D5CC] bg-[#FAF9F6] p-8 text-center text-sm text-[#5A676A]">
                  Belum ada kamar yang terdaftar di database Hotel Yeoyu.
                </div>
              ) : (
                <div
                  role="radiogroup"
                  aria-label="Pilihan kamar tersedia"
                  className="grid sm:grid-cols-2 gap-3.5"
                >
                  {rooms.map((room) => {
                    const isSelected = room.id === selectedRoomId;
                    const disabled = !room.is_bookable;
                    return (
                      <button
                        key={room.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSelectedRoomId(room.id);
                          setError(null);
                        }}
                        className={`relative text-left rounded-[6px] border p-3 flex items-center gap-3.5 transition-all cursor-pointer ${
                          isSelected
                            ? "border-[var(--teal)] border-[1.5px] bg-[#F2F9F8] shadow-sm"
                            : disabled
                            ? "border-[#E5E2DA] bg-[#F7F6F3] opacity-75 hover:opacity-90"
                            : "border-[#E5E2DA] bg-white hover:border-[#B9DEDA] hover:bg-[#FAF9F6]"
                        }`}
                      >
                        {/* Top-right circular checkmark when selected */}
                        {isSelected && (
                          <span
                            aria-hidden="true"
                            className="absolute top-2.5 right-2.5 w-5 h-5 rounded-full bg-[var(--teal)] text-white flex items-center justify-center"
                          >
                            <Check className="w-3 h-3" />
                          </span>
                        )}

                        {/* Square-rounded thumbnail */}
                        <div className="w-20 h-20 rounded-[4px] overflow-hidden bg-[#EAE7DF] shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={room.image}
                            alt={room.title}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        {/* Metadata */}
                        <div className="min-w-0 flex-1 pr-5 space-y-1">
                          <div className="font-brand text-lg font-semibold text-[var(--slate)] leading-tight truncate">
                            {room.title}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-[#6B7678]">
                            <Users
                              aria-hidden="true"
                              className="w-3 h-3 shrink-0"
                            />
                            <span>
                              Maks. {room.capacity} tamu · Lt.{room.floor}
                            </span>
                          </div>
                          <div className="font-mono-code text-xs font-bold text-[var(--slate)]">
                            {formatRupiah(room.price_per_night)}{" "}
                            <span className="font-sans font-normal text-[#6B7678]">
                              / malam
                            </span>
                          </div>
                          <div>
                            <span
                              className={`inline-flex items-center rounded-[4px] px-2 py-0.5 text-[10px] font-semibold ${
                                room.is_bookable
                                  ? "bg-[#EAF5F4] text-[#175E5B]"
                                  : room.availability_status === "booked"
                                  ? "bg-[#FDF0F1] text-[#9B2C2C]"
                                  : "bg-[#EFECE6] text-[#5A676A]"
                              }`}
                            >
                              {room.is_bookable
                                ? "Tersedia untuk tanggal ini"
                                : room.availability_status === "booked"
                                ? "Sudah dipesan tanggal ini"
                                : room.availability_status === "maintenance"
                                ? "Dalam perawatan"
                                : "Tidak tersedia"}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 3-Column Date & Guest Inputs */}
              <div className="grid sm:grid-cols-3 gap-4 pt-4 border-t border-[#E5E2DA]">
                <div className="space-y-1.5">
                  <label
                    htmlFor="pesan-checkin"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Tanggal Check-In
                  </label>
                  <input
                    id="pesan-checkin"
                    type="date"
                    required
                    min={minToday}
                    value={checkIn}
                    onChange={(e) => handleCheckInChange(e.target.value)}
                    className="field-input tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pesan-checkout"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Tanggal Check-Out
                  </label>
                  <input
                    id="pesan-checkout"
                    type="date"
                    required
                    min={addDaysIso(checkIn, 1)}
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="field-input tabular-nums"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pesan-guests"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Jumlah Tamu
                  </label>
                  <select
                    id="pesan-guests"
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    className="field-input"
                  >
                    {Array.from(
                      { length: maxGuestsForSelected },
                      (_, i) => i + 1
                    ).map((n) => (
                      <option key={n} value={n}>
                        {n} Tamu
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Step 2: Guest Information Form */}
            <section className="bg-white border border-[#E5E2DA] rounded-[6px] p-5 sm:p-6 space-y-5">
              <div className="flex items-center gap-2.5 border-b border-[#E5E2DA] pb-4">
                <span className="w-6 h-6 rounded-full bg-[var(--slate)] text-white text-xs font-mono-code font-semibold flex items-center justify-center">
                  2
                </span>
                <h2 className="text-base font-bold text-[var(--slate)]">
                  Data Tamu Pemesan
                </h2>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="pesan-name"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Nama Lengkap <span className="text-[#c53030]">*</span>
                  </label>
                  <input
                    id="pesan-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Sesuai KTP / Paspor"
                    className="field-input"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pesan-email"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Email <span className="text-[#c53030]">*</span>
                  </label>
                  <input
                    id="pesan-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="field-input"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="pesan-phone"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Nomor Telepon / WhatsApp{" "}
                    <span className="text-[#c53030]">*</span>
                  </label>
                  <input
                    id="pesan-phone"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="field-input font-mono-code"
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="pesan-notes"
                    className="block text-xs font-semibold text-[var(--slate)]"
                  >
                    Permintaan Khusus (opsional)
                  </label>
                  <textarea
                    id="pesan-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: perkiraan jam tiba sore, bantal tambahan, kamar tenang"
                    className="field-input resize-none"
                  />
                </div>
              </div>

              <label
                htmlFor="pesan-agree"
                className="flex items-start gap-2.5 text-xs text-[#5A676A] cursor-pointer pt-1"
              >
                <input
                  id="pesan-agree"
                  type="checkbox"
                  checked={agreedPolicy}
                  onChange={(e) => setAgreedPolicy(e.target.checked)}
                  className="accent-[var(--teal)] mt-0.5"
                />
                <span>
                  Saya memastikan data tamu sudah benar dan menyetujui jadwal
                  check-in (14:00 WIB) serta check-out (12:00 WIB) Hotel Yeoyu.
                </span>
              </label>
            </section>
          </div>

          {/* RIGHT COLUMN: STICKY RINGKASAN RESERVASI */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
            <div className="bg-white border border-[#E5E2DA] rounded-[6px] overflow-hidden">
              {selectedRoom && (
                <div className="aspect-[16/9] bg-[#EAE7DF] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selectedRoom.image}
                    alt={selectedRoom.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="p-5 space-y-5">
                <div className="border-b border-[#E5E2DA] pb-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--teal)]">
                    Ringkasan Reservasi
                  </div>
                  <h3 className="font-brand text-2xl text-[var(--slate)] mt-0.5 leading-tight">
                    {selectedRoom ? selectedRoom.title : "Belum ada kamar dipilih"}
                  </h3>
                  {selectedRoom && (
                    <p className="text-xs text-[#6B7678] mt-0.5">
                      Tipe {selectedRoom.room_type} · {selectedRoom.area_sqm} m²
                      · {selectedRoom.bed_type}
                    </p>
                  )}
                </div>

                <dl className="space-y-2.5 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#6B7678]">Check-In</dt>
                    <dd className="font-medium text-[var(--slate)] tabular-nums">
                      {formatDateId(checkIn)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#6B7678]">Check-Out</dt>
                    <dd className="font-medium text-[var(--slate)] tabular-nums">
                      {formatDateId(checkOut)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#6B7678]">Jumlah Tamu</dt>
                    <dd className="font-medium text-[var(--slate)] tabular-nums">
                      {guests} Orang
                    </dd>
                  </div>
                  {selectedRoom && (
                    <div className="flex justify-between gap-3 pt-2 border-t border-[#E5E2DA]">
                      <dt className="text-[#6B7678]">
                        {formatRupiah(selectedRoom.price_per_night)} × {nights}{" "}
                        malam
                      </dt>
                      <dd className="font-mono-code font-semibold text-[var(--slate)]">
                        {formatRupiah(totalPrice)}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="pt-3 border-t border-[#E5E2DA] flex items-baseline justify-between gap-3">
                  <span className="text-xs font-semibold text-[var(--slate)]">
                    Total Bayar
                  </span>
                  <span className="font-brand text-3xl font-semibold text-[var(--slate)] tabular-nums">
                    {formatRupiah(totalPrice)}
                  </span>
                </div>

                {selectedRoom && (
                  <div
                    className={`rounded-[4px] px-3 py-2 text-xs flex items-center gap-2 ${
                      selectedRoom.is_bookable
                        ? "bg-[#EAF5F4] text-[#175E5B]"
                        : "bg-[#FDF0F1] text-[#9B2C2C]"
                    }`}
                  >
                    {selectedRoom.is_bookable ? (
                      <>
                        <CheckCircle2
                          aria-hidden="true"
                          className="w-3.5 h-3.5 shrink-0"
                        />
                        <span>
                          Tersedia untuk tanggal ini (sisa{" "}
                          {selectedTypeRemaining} kamar tipe{" "}
                          {selectedRoom.room_type})
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertCircle
                          aria-hidden="true"
                          className="w-3.5 h-3.5 shrink-0"
                        />
                        <span>
                          Kamar tidak tersedia pada tanggal ini. Pilih kamar
                          atau tanggal lain.
                        </span>
                      </>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !selectedRoom ||
                    !selectedRoom.is_bookable ||
                    nights < 1
                  }
                  className="btn-primary w-full py-3 text-sm"
                >
                  <span>
                    {submitting
                      ? "Menyimpan Reservasi..."
                      : "Kirim Reservasi & Lanjut Bayar"}
                  </span>
                  <ArrowRight aria-hidden="true" className="w-4 h-4" />
                </button>

                <p className="text-[11px] text-center text-[#6B7678]">
                  Pembayaran QRIS &amp; Transfer Bank (BCA, BRI, BNI, Mandiri,
                  Permata, CIMB) langsung tersedia di langkah berikutnya.
                </p>
              </div>
            </div>

            {/* Hotel Policy Card */}
            <div className="bg-white border border-[#E5E2DA] rounded-[6px] p-5 space-y-3 text-xs text-[#5A676A]">
              <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--slate)]">
                Kebijakan Menginap
              </h3>
              <ul className="space-y-2">
                <li className="flex items-start gap-2">
                  <Clock
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)] shrink-0 mt-0.5"
                  />
                  <span>Check-in mulai 14:00 WIB · Check-out maks. 12:00 WIB</span>
                </li>
                <li className="flex items-start gap-2">
                  <CalendarDays
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)] shrink-0 mt-0.5"
                  />
                  <span>
                    Tanggal kamar langsung dikunci otomatis setelah reservasi
                    dibuat
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)] shrink-0 mt-0.5"
                  />
                  <span>
                    Sudah punya kode booking?{" "}
                    <Link
                      href="/pembayaran"
                      className="font-semibold text-[var(--teal)] hover:underline"
                    >
                      Cek status &amp; E-Voucher →
                    </Link>
                  </span>
                </li>
              </ul>
            </div>
          </aside>
        </form>
      </main>
    </div>
  );
}
