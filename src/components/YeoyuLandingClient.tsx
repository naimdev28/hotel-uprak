"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Menu,
  X,
} from "lucide-react";
import { formatDateId, formatRupiah } from "@/lib/format";
import type { RoomStatus, RoomType } from "@/lib/types";

export interface PublicRoomItem {
  id: number;
  room_number: string;
  room_type: RoomType;
  title: string;
  floor: number;
  capacity: number;
  price_per_night: number;
  status: RoomStatus;
  availability_status:
    | "available"
    | "booked"
    | "occupied"
    | "cleaning"
    | "maintenance";
  is_bookable: boolean;
  description: string;
  image: string;
  area_sqm: number;
  bed_type: string;
  view_label: string;
  facilities: string[];
  booked_ranges: { check_in_date: string; check_out_date: string }[];
}

interface BookingConfirmation {
  id: number;
  booking_code: string;
  room_number: string;
  room_type: string;
  guest_name: string;
  guest_phone: string;
  guest_email: string;
  guest_count: number;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  total_price: number;
  payment_url: string;
}

const ROOM_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "Semua Tipe" },
  { value: "Standard", label: "Standard" },
  { value: "Superior", label: "Superior" },
  { value: "Deluxe", label: "Deluxe" },
  { value: "Suite", label: "Suite" },
];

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

function rangesOverlap(
  bookedRanges: { check_in_date: string; check_out_date: string }[],
  checkIn: string,
  checkOut: string
): boolean {
  if (!checkIn || !checkOut || checkOut <= checkIn) return false;
  return bookedRanges.some(
    (b) => b.check_in_date < checkOut && b.check_out_date > checkIn
  );
}

function availabilityPresentation(
  status: PublicRoomItem["availability_status"],
  hasDateFilter: boolean
): { label: string; dotClass: string; textClass: string } {
  if (status === "available") {
    return {
      label: hasDateFilter ? "Tersedia untuk tanggal ini" : "Tersedia",
      dotClass: "bg-[#278c88]",
      textClass: "text-[#175e5b]",
    };
  }
  if (status === "booked") {
    return {
      label: "Sudah dipesan pada tanggal ini",
      dotClass: "bg-[#c53030]",
      textClass: "text-[#9b2c2c]",
    };
  }
  if (status === "occupied") {
    return {
      label: "Sedang terisi hari ini",
      dotClass: "bg-[#2b6cb0]",
      textClass: "text-[#234866]",
    };
  }
  if (status === "cleaning") {
    return {
      label: "Tersedia (persiapan kamar)",
      dotClass: "bg-[#d69e2e]",
      textClass: "text-[#8a580c]",
    };
  }
  return {
    label: "Dalam perawatan",
    dotClass: "bg-[#718096]",
    textClass: "text-[#526066]",
  };
}

function attachSafariLightDismiss(dialog: HTMLDialogElement | null) {
  if (!dialog) return () => {};
  if (
    typeof HTMLDialogElement !== "undefined" &&
    "closedBy" in HTMLDialogElement.prototype
  ) {
    return () => {};
  }

  const isOutside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    );
  };

  let pressedOutside = false;
  const onPointerDown = (e: PointerEvent) => {
    pressedOutside = isOutside(e);
  };
  const onPointerUp = (e: PointerEvent) => {
    if (pressedOutside && isOutside(e)) {
      dialog.close();
    }
    pressedOutside = false;
  };

  dialog.addEventListener("pointerdown", onPointerDown);
  dialog.addEventListener("pointerup", onPointerUp);
  return () => {
    dialog.removeEventListener("pointerdown", onPointerDown);
    dialog.removeEventListener("pointerup", onPointerUp);
  };
}

export function YeoyuLandingClient({
  initialRooms,
  staffHref,
}: {
  initialRooms: PublicRoomItem[];
  staffHref: string | null;
}) {
  const minToday = useMemo(() => todayIso(0), []);
  const [rooms, setRooms] = useState<PublicRoomItem[]>(initialRooms);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [roomsError, setRoomsError] = useState<string | null>(null);

  // Filters
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [roomType, setRoomType] = useState("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [guests, setGuests] = useState("1");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Dialog states
  const [detailRoom, setDetailRoom] = useState<PublicRoomItem | null>(null);
  const [bookingRoom, setBookingRoom] = useState<PublicRoomItem | null>(null);
  const detailDialogRef = useRef<HTMLDialogElement | null>(null);
  const bookingDialogRef = useRef<HTMLDialogElement | null>(null);

  // Booking form state
  const [bookCheckIn, setBookCheckIn] = useState(todayIso(0));
  const [bookCheckOut, setBookCheckOut] = useState(todayIso(1));
  const [bookGuests, setBookGuests] = useState(1);
  const [guestName, setGuestName] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestNotes, setGuestNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(
    null
  );
  const [copiedCode, setCopiedCode] = useState(false);
  const [recentBookingCode, setRecentBookingCode] = useState<string | null>(
    null
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem("yeoyu_recent_booking");
      if (saved) setRecentBookingCode(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const hasDateFilter = Boolean(checkIn && checkOut && checkOut > checkIn);

  const fetchRooms = useCallback(
    async (opts?: { ci?: string; co?: string }) => {
      const ci = opts?.ci !== undefined ? opts.ci : checkIn;
      const co = opts?.co !== undefined ? opts.co : checkOut;

      setLoadingRooms(true);
      setRoomsError(null);
      try {
        const qs = new URLSearchParams();
        if (ci && co && co > ci) {
          qs.set("check_in", ci);
          qs.set("check_out", co);
        }
        const url = `/api/public/rooms${qs.toString() ? `?${qs.toString()}` : ""}`;
        const res = await fetch(url, { cache: "no-store" });
        const payload = await res.json();
        if (!res.ok) {
          throw new Error(payload.error || "Gagal memuat data kamar.");
        }
        setRooms(payload.rooms || []);
      } catch (err: unknown) {
        setRoomsError(
          err instanceof Error ? err.message : "Gagal memperbarui ketersediaan."
        );
      } finally {
        setLoadingRooms(false);
      }
    },
    [checkIn, checkOut]
  );

  // Refetch live availability when both dates are valid or cleared
  useEffect(() => {
    if ((checkIn && checkOut && checkOut > checkIn) || (!checkIn && !checkOut)) {
      fetchRooms({ ci: checkIn, co: checkOut });
    }
  }, [checkIn, checkOut, fetchRooms]);

  // Manage native detail dialog
  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (detailRoom && !dialog.open) {
      dialog.showModal();
    } else if (!detailRoom && dialog.open) {
      dialog.close();
    }
    return attachSafariLightDismiss(dialog);
  }, [detailRoom]);

  // Manage native booking dialog
  useEffect(() => {
    const dialog = bookingDialogRef.current;
    if (!dialog) return;
    if (bookingRoom && !dialog.open) {
      dialog.showModal();
    } else if (!bookingRoom && dialog.open) {
      dialog.close();
    }
    return attachSafariLightDismiss(dialog);
  }, [bookingRoom]);

  const filteredRooms = useMemo(() => {
    const maxP = maxPrice ? Number(maxPrice) : null;
    const minG = Number(guests || 1);

    return rooms.filter((r) => {
      if (roomType !== "all" && r.room_type !== roomType) return false;
      if (maxP !== null && !Number.isNaN(maxP) && maxP > 0 && r.price_per_night > maxP) {
        return false;
      }
      if (!Number.isNaN(minG) && minG > 1 && r.capacity < minG) return false;
      return true;
    });
  }, [rooms, roomType, maxPrice, guests]);

  const priceBounds = useMemo(() => {
    if (rooms.length === 0) return { min: 0, max: 0 };
    const vals = rooms.map((r) => r.price_per_night);
    return { min: Math.min(...vals), max: Math.max(...vals) };
  }, [rooms]);

  const activeFiltersCount = [
    hasDateFilter,
    roomType !== "all",
    Boolean(maxPrice),
    Number(guests) > 1,
  ].filter(Boolean).length;

  function openBookingModal(room: PublicRoomItem) {
    setDetailRoom(null);
    setBookingRoom(room);
    setConfirmation(null);
    setBookingError(null);
    const initialIn = checkIn || todayIso(0);
    const initialOut =
      checkOut && checkOut > initialIn ? checkOut : addDaysIso(initialIn, 1);
    setBookCheckIn(initialIn);
    setBookCheckOut(initialOut);
    setBookGuests(Math.min(Number(guests || 1), room.capacity));
  }

  function closeBookingModal() {
    setBookingRoom(null);
    setConfirmation(null);
    setBookingError(null);
  }

  function handleFilterCheckInChange(nextIn: string) {
    setCheckIn(nextIn);
    if (!nextIn) {
      setCheckOut("");
      return;
    }
    if (!checkOut || checkOut <= nextIn) {
      setCheckOut(addDaysIso(nextIn, 1));
    }
  }

  function handleBookCheckInChange(nextIn: string) {
    setBookCheckIn(nextIn);
    if (nextIn && (!bookCheckOut || bookCheckOut <= nextIn)) {
      setBookCheckOut(addDaysIso(nextIn, 1));
    }
  }

  function resetFilters() {
    setCheckIn("");
    setCheckOut("");
    setRoomType("all");
    setMaxPrice("");
    setGuests("1");
  }

  function handleHeroSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const el = document.getElementById("kamar");
    el?.scrollIntoView({ behavior: "smooth" });
  }

  const bookingNights = computeNights(bookCheckIn, bookCheckOut);
  const bookingTotal = bookingRoom
    ? bookingRoom.price_per_night * bookingNights
    : 0;
  const bookingDateConflict = bookingRoom
    ? rangesOverlap(bookingRoom.booked_ranges, bookCheckIn, bookCheckOut)
    : false;

  async function handleConfirmBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingRoom) return;

    if (bookingNights < 1) {
      setBookingError(
        "Tanggal check-out harus minimal 1 malam setelah tanggal check-in."
      );
      return;
    }
    if (bookingDateConflict) {
      setBookingError(
        "Kamar ini sudah dipesan tamu lain pada rentang tanggal tersebut. Silakan pilih tanggal lain."
      );
      return;
    }

    setSubmitting(true);
    setBookingError(null);

    try {
      const res = await fetch("/api/public/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room_id: bookingRoom.id,
          check_in_date: bookCheckIn,
          check_out_date: bookCheckOut,
          guest_count: bookGuests,
          guest_name: guestName.trim(),
          guest_phone: guestPhone.trim(),
          guest_email: guestEmail.trim(),
          notes: guestNotes.trim() || null,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Gagal memproses pemesanan.");
      }

      setConfirmation(payload);
      setGuestNotes("");
      if (payload.booking_code) {
        try {
          localStorage.setItem("yeoyu_recent_booking", payload.booking_code);
          setRecentBookingCode(payload.booking_code);
        } catch {
          // ignore storage errors
        }
      }
      // Refresh live rooms so the newly booked dates immediately lock out!
      await fetchRooms({ ci: checkIn, co: checkOut });
    } catch (err: unknown) {
      setBookingError(
        err instanceof Error ? err.message : "Gagal memproses pemesanan."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyBookingCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[var(--ink-primary)]">
      <a
        href="#kamar"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[4px] focus:bg-[var(--slate)] focus:px-3 py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Langsung ke daftar kamar
      </a>

      {/* TOP NAVIGATION */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E5E2DA]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-6">
          <a
            href="#beranda"
            className="flex items-baseline gap-2.5 text-[var(--slate)]"
          >
            <span className="font-brand text-[30px] leading-none tracking-[0.06em]">
              Yeoyu
            </span>
            <span className="hidden sm:inline text-[10px] uppercase tracking-[0.22em] text-[#6B7678]">
              Hotel
            </span>
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-8 text-[13px] font-medium text-[#4A5759]"
          >
            <a
              href="#beranda"
              className="hover:text-[var(--slate)] transition-colors"
            >
              Beranda
            </a>
            <a
              href="#kamar"
              className="hover:text-[var(--slate)] transition-colors"
            >
              Kamar
            </a>
            <a
              href="#fasilitas"
              className="hover:text-[var(--slate)] transition-colors"
            >
              Fasilitas
            </a>
            <a
              href="#kontak"
              className="hover:text-[var(--slate)] transition-colors"
            >
              Kontak
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-5">
            <Link
              href={
                recentBookingCode
                  ? `/pembayaran/${encodeURIComponent(recentBookingCode)}`
                  : "/pembayaran"
              }
              className="text-xs font-medium text-[#5A676A] hover:text-[var(--slate)] transition-colors"
            >
              Cek Pesanan
            </Link>
            <Link
              href={staffHref || "/login"}
              className="text-xs font-medium text-[#5A676A] hover:text-[var(--slate)] transition-colors"
            >
              {staffHref ? "Dashboard Staf" : "Login Staf"}
            </Link>
            <a
              href="#kamar"
              className="inline-flex items-center justify-center rounded-[4px] bg-[var(--slate)] px-4 py-2 text-xs font-semibold tracking-[0.03em] text-white hover:bg-[var(--slate-hover)] transition-colors"
            >
              Pesan Sekarang
            </a>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Tutup navigasi" : "Buka navigasi"}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 rounded-[4px] border border-[#DDD9D0] text-[var(--slate)] cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X aria-hidden="true" className="w-4 h-4" />
            ) : (
              <Menu aria-hidden="true" className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E5E2DA] bg-[#FAF9F6] px-5 py-5 space-y-4">
            <nav className="flex flex-col gap-3 text-sm font-medium text-[var(--slate)]">
              <a href="#beranda" onClick={() => setMobileMenuOpen(false)}>
                Beranda
              </a>
              <a href="#kamar" onClick={() => setMobileMenuOpen(false)}>
                Kamar
              </a>
              <a href="#fasilitas" onClick={() => setMobileMenuOpen(false)}>
                Fasilitas
              </a>
              <a href="#kontak" onClick={() => setMobileMenuOpen(false)}>
                Kontak
              </a>
            </nav>
            <div className="pt-3 border-t border-[#E5E2DA] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-xs text-[#5A676A]">
                <Link
                  href={
                    recentBookingCode
                      ? `/pembayaran/${encodeURIComponent(recentBookingCode)}`
                      : "/pembayaran"
                  }
                  className="hover:text-[var(--slate)]"
                >
                  Cek Pesanan / E-Voucher
                </Link>
                <Link
                  href={staffHref || "/login"}
                  className="hover:text-[var(--slate)]"
                >
                  {staffHref ? "Dashboard Staf" : "Login Staf"}
                </Link>
              </div>
              <a
                href="#kamar"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-[4px] bg-[var(--slate)] px-4 py-2 text-xs font-semibold text-white"
              >
                Pesan Sekarang
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Quick Return Banner for Guests Who Already Booked on This Browser */}
      {recentBookingCode && (
        <div className="bg-[#EAF5F4] border-b border-[#B9DEDA] text-[#175E5B]">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              Pesanan terakhir Anda:{" "}
              <strong className="font-mono-code text-[var(--slate)]">
                {recentBookingCode}
              </strong>
            </span>
            <div className="flex items-center gap-3">
              <Link
                href={`/pembayaran/${encodeURIComponent(recentBookingCode)}`}
                className="font-semibold text-[var(--teal)] hover:underline"
              >
                Lihat Status &amp; E-Voucher Check-In →
              </Link>
              <button
                type="button"
                aria-label="Sembunyikan info pesanan terakhir"
                onClick={() => {
                  setRecentBookingCode(null);
                  try {
                    localStorage.removeItem("yeoyu_recent_booking");
                  } catch {
                    // ignore
                  }
                }}
                className="p-0.5 rounded hover:bg-[#d7eeec] cursor-pointer"
              >
                <X aria-hidden="true" className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      <main>
        {/* 1. ARCHITECTURAL FULL-BLEED HERO */}
        <section
          id="beranda"
          className="relative min-h-[78vh] lg:min-h-[84vh] flex flex-col justify-end overflow-hidden bg-[#1D2D31]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/yeoyu/hero-hotel.jpg"
            alt="Arsitektur luar dan kolam refleksi Hotel Yeoyu di pagi hari"
            fetchPriority="high"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[#172427]/50"
          />

          <div className="relative z-10 max-w-6xl w-full mx-auto px-5 sm:px-8 pt-28 pb-12 sm:pb-16 space-y-10">
            <div className="max-w-2xl space-y-5">
              <h1 className="font-brand text-5xl sm:text-6xl lg:text-[68px] leading-[1.04] tracking-[-0.01em] text-white">
                Temukan ketenangan di tengah kesibukan.
              </h1>
              <p className="text-sm sm:text-base leading-relaxed text-[#E7ECEB] max-w-xl">
                Hotel Yeoyu menghadirkan ruang inap berarsitektur kayu alami dan
                batu kapur hangat. Pilih kamar sesuai kebutuhan Anda, cek
                ketersediaan secara langsung, dan pesan tanpa perlu membuat akun.
              </p>
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <a
                  href="#kamar"
                  className="inline-flex items-center gap-2 rounded-[4px] bg-white px-5 py-3 text-xs sm:text-sm font-semibold text-[var(--slate)] hover:bg-[#F2F0EA] transition-colors"
                >
                  <span>Lihat Kamar</span>
                  <ArrowRight aria-hidden="true" className="w-4 h-4" />
                </a>
                <a
                  href="#kamar"
                  onClick={(e) => {
                    const firstAvailable = rooms.find((r) => r.is_bookable);
                    if (firstAvailable) {
                      e.preventDefault();
                      openBookingModal(firstAvailable);
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-[4px] bg-[var(--teal)] px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--teal-hover)] transition-colors"
                >
                  <span>Pesan Sekarang</span>
                </a>
              </div>
            </div>

            {/* Integrated Availability Bar */}
            <form
              onSubmit={handleHeroSearchSubmit}
              aria-label="Cek ketersediaan tanggal menginap"
              className="bg-[#FAF9F6] border border-[#E5E2DA] rounded-[4px] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 items-end"
            >
              <div className="lg:col-span-3 space-y-1.5">
                <label
                  htmlFor="hero-checkin"
                  className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C696C]"
                >
                  Check-In
                </label>
                <input
                  id="hero-checkin"
                  type="date"
                  min={minToday}
                  value={checkIn}
                  onChange={(e) => handleFilterCheckInChange(e.target.value)}
                  className="field-input tabular-nums bg-white"
                />
              </div>

              <div className="lg:col-span-3 space-y-1.5">
                <label
                  htmlFor="hero-checkout"
                  className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C696C]"
                >
                  Check-Out
                </label>
                <input
                  id="hero-checkout"
                  type="date"
                  min={checkIn ? addDaysIso(checkIn, 1) : addDaysIso(minToday, 1)}
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="field-input tabular-nums bg-white"
                />
              </div>

              <div className="lg:col-span-3 space-y-1.5">
                <label
                  htmlFor="hero-guests"
                  className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C696C]"
                >
                  Jumlah Tamu
                </label>
                <select
                  id="hero-guests"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  className="field-input bg-white"
                >
                  <option value="1">1 Tamu</option>
                  <option value="2">2 Tamu</option>
                  <option value="3">3 Tamu</option>
                  <option value="4">4 Tamu</option>
                </select>
              </div>

              <div className="lg:col-span-3">
                <button
                  type="submit"
                  className="w-full rounded-[4px] bg-[var(--slate)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--slate-hover)] transition-colors cursor-pointer"
                >
                  Cek Ketersediaan
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* 2. EDITORIAL INTRODUCTION (ABOUT HOTEL YEOYU) */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 border-b border-[#E5E2DA]">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-16 items-start">
            <div className="lg:col-span-5">
              <h2 className="font-brand text-3xl sm:text-4xl leading-[1.16] text-[var(--slate)]">
                Sebuah ruang jeda yang dirancang dengan kesederhanaan.
              </h2>
            </div>

            <div className="lg:col-span-7 space-y-7">
              <p className="text-sm sm:text-[15px] leading-[1.8] text-[#4A5759] max-w-[65ch]">
                Terinspirasi dari makna <em>yeoyu</em> — kelapangan waktu dan
                ketenangan pikiran — setiap sudut Hotel Yeoyu menyingkirkan
                kebisingan yang tidak perlu. Cahaya alami, material kayu ek, dan
                pelayanan yang sigap berpadu agar Anda dapat beristirahat atau
                bekerja dengan nyaman.
              </p>

              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-6 border-t border-[#E5E2DA] text-xs">
                <div>
                  <dt className="text-[#6B7678]">Check-In / Check-Out</dt>
                  <dd className="mt-1 font-mono-code font-semibold text-[var(--slate)]">
                    14:00 · 12:00 WIB
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B7678]">Layanan Front Desk</dt>
                  <dd className="mt-1 font-semibold text-[var(--slate)]">
                    24 Jam Setiap Hari
                  </dd>
                </div>
                <div>
                  <dt className="text-[#6B7678]">Pembayaran</dt>
                  <dd className="mt-1 font-semibold text-[var(--slate)]">
                    QRIS &amp; Transfer Bank
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>

        {/* 3. PILIHAN KAMAR (LIVE FROM TIDB DATABASE) */}
        <section
          id="kamar"
          className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 border-b border-[#E5E2DA] space-y-10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-brand text-3xl sm:text-4xl leading-tight text-[var(--slate)]">
                Pilihan Kamar Hotel Yeoyu
              </h2>
              <p className="text-sm text-[#5A676A] leading-relaxed">
                Harga dan ketersediaan ditampilkan secara langsung dari sistem
                reservasi kami. Pilih tanggal menginap untuk memastikan kamar
                tersedia pada jadwal Anda.
              </p>
            </div>

            <div className="text-xs font-mono-code text-[#5A676A]">
              {loadingRooms
                ? "Memeriksa ketersediaan..."
                : `${filteredRooms.length} dari ${rooms.length} kamar ditampilkan`}
            </div>
          </div>

          {/* Unboxed Horizontal Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 pb-6 border-b border-[#E5E2DA] items-end">
            <div className="lg:col-span-2 space-y-1.5">
              <label
                htmlFor="filter-type"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5C696C]"
              >
                Tipe Kamar
              </label>
              <select
                id="filter-type"
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                className="field-input bg-white"
              >
                {ROOM_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-3 space-y-1.5">
              <label
                htmlFor="filter-max-price"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5C696C]"
              >
                Batas Harga / Malam
              </label>
              <select
                id="filter-max-price"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="field-input bg-white"
              >
                <option value="">
                  Semua Harga
                  {priceBounds.max > 0
                    ? ` (mulai ${formatRupiah(priceBounds.min)})`
                    : ""}
                </option>
                <option value="400000">Maksimal Rp 400.000</option>
                <option value="600000">Maksimal Rp 600.000</option>
                <option value="1000000">Maksimal Rp 1.000.000</option>
                <option value="1500000">Maksimal Rp 1.500.000</option>
                <option value="2500000">Maksimal Rp 2.500.000</option>
              </select>
            </div>

            <div className="lg:col-span-2 space-y-1.5">
              <label
                htmlFor="filter-checkin"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5C696C]"
              >
                Check-In
              </label>
              <input
                id="filter-checkin"
                type="date"
                min={minToday}
                value={checkIn}
                onChange={(e) => handleFilterCheckInChange(e.target.value)}
                className="field-input tabular-nums bg-white"
              />
            </div>

            <div className="lg:col-span-2 space-y-1.5">
              <label
                htmlFor="filter-checkout"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5C696C]"
              >
                Check-Out
              </label>
              <input
                id="filter-checkout"
                type="date"
                min={checkIn ? addDaysIso(checkIn, 1) : addDaysIso(minToday, 1)}
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="field-input tabular-nums bg-white"
              />
            </div>

            <div className="lg:col-span-2 space-y-1.5">
              <label
                htmlFor="filter-guests"
                className="block text-[11px] font-semibold uppercase tracking-[0.07em] text-[#5C696C]"
              >
                Kapasitas
              </label>
              <select
                id="filter-guests"
                value={guests}
                onChange={(e) => setGuests(e.target.value)}
                className="field-input bg-white"
              >
                <option value="1">Min. 1 Tamu</option>
                <option value="2">Min. 2 Tamu</option>
                <option value="3">Min. 3 Tamu</option>
                <option value="4">Min. 4 Tamu</option>
              </select>
            </div>

            <div className="lg:col-span-1 flex justify-end">
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-semibold text-[var(--teal)] hover:underline py-2.5 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {roomsError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[4px] border border-[#f5c2c7] bg-[#fdf0f1] px-4 py-3 text-sm text-[#9b2c2c]"
            >
              <AlertCircle
                aria-hidden="true"
                className="w-4 h-4 mt-0.5 shrink-0"
              />
              <span>{roomsError}</span>
            </div>
          )}

          {/* Room Listing */}
          {rooms.length === 0 ? (
            <div className="py-16 text-center space-y-3 border border-dashed border-[#D8D5CC] bg-white px-6">
              <h3 className="font-brand text-2xl text-[var(--slate)]">
                Daftar Kamar Belum Tersedia
              </h3>
              <p className="text-sm text-[#5A676A] max-w-md mx-auto">
                Saat ini belum ada unit kamar yang didaftarkan oleh pengelola
                hotel. Silakan periksa kembali beberapa saat lagi atau hubungi
                resepsionis kami.
              </p>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="py-16 text-center space-y-4 border border-[#E5E2DA] bg-white px-6">
              <h3 className="font-brand text-2xl text-[var(--slate)]">
                Tidak ada kamar yang sesuai filter
              </h3>
              <p className="text-sm text-[#5A676A] max-w-md mx-auto">
                Coba ubah tipe kamar, rentang harga, kapasitas tamu, atau
                tanggal menginap Anda.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="btn-secondary text-xs"
              >
                Tampilkan Semua Kamar
              </button>
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-x-10 gap-y-14">
              {filteredRooms.map((room) => {
                const avail = availabilityPresentation(
                  room.availability_status,
                  hasDateFilter
                );
                return (
                  <article
                    key={room.id}
                    className="group flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-4">
                      {/* Large Editorial Room Photo */}
                      <div className="relative aspect-[4/3] overflow-hidden bg-[#EAE7DF] rounded-[2px]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={room.image}
                          alt={`${room.title} — Hotel Yeoyu`}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                        />
                      </div>

                      {/* Room Header & Price */}
                      <div className="flex items-start justify-between gap-4 pt-1">
                        <div>
                          <h3 className="font-brand text-[26px] leading-tight text-[var(--slate)]">
                            {room.title}
                          </h3>
                          <p className="text-xs text-[#6B7678] mt-1 tabular-nums">
                            Tipe {room.room_type} · Lantai {room.floor} ·{" "}
                            {room.area_sqm} m² · Maks. {room.capacity} tamu
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-code text-base font-semibold text-[var(--slate)]">
                            {formatRupiah(room.price_per_night)}
                          </div>
                          <div className="text-[11px] text-[#6B7678]">
                            per malam
                          </div>
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-sm leading-relaxed text-[#4A5759]">
                        {room.description}
                      </p>

                      {/* Clean Inline Facilities List */}
                      <p className="text-xs text-[#6B7678] leading-relaxed">
                        {room.facilities.slice(0, 5).join("  ·  ")}
                      </p>
                    </div>

                    {/* Availability & Actions */}
                    <div className="pt-4 border-t border-[#E5E2DA] flex flex-wrap items-center justify-between gap-3">
                      <div
                        className={`inline-flex items-center gap-2 text-xs font-medium ${avail.textClass}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-2 h-2 rounded-full ${avail.dotClass}`}
                        />
                        <span>{avail.label}</span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setDetailRoom(room)}
                          className="rounded-[4px] border border-[#CFCBC0] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--slate)] hover:bg-[#F2F0EA] transition-colors cursor-pointer"
                        >
                          Lihat Detail
                        </button>
                        <button
                          type="button"
                          disabled={!room.is_bookable}
                          onClick={() => openBookingModal(room)}
                          className="rounded-[4px] bg-[var(--teal)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--teal-hover)] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          Pilih Kamar
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. FASILITAS HOTEL */}
        <section
          id="fasilitas"
          className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 space-y-12"
        >
          <div className="grid lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-6">
              <h2 className="font-brand text-3xl sm:text-4xl leading-tight text-[var(--slate)]">
                Fasilitas untuk menemani waktu istirahat Anda.
              </h2>
            </div>
            <div className="lg:col-span-6">
              <p className="text-sm leading-relaxed text-[#5A676A]">
                Setiap fasilitas di Hotel Yeoyu dirancang agar tamu dapat
                melambat sejenak — mulai dari kolam renang terbuka hingga ruang
                santai dengan sajian teh hangat.
              </p>
            </div>
          </div>

          <div className="aspect-[16/9] sm:aspect-[21/9] overflow-hidden rounded-[2px] bg-[#EAE7DF]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/yeoyu/facility-sanctuary.jpg"
              alt="Paviliun terbuka dan kolam renang tenang di Hotel Yeoyu"
              loading="lazy"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-x-14 divide-y sm:divide-y-0 divide-[#E5E2DA]">
            {[
              {
                name: "Kolam Renang & Paviliun Terbuka",
                detail:
                  "Buka setiap hari pukul 06:00 – 20:00 WIB, dikelilingi taman tenang dan dek kayu alami untuk bersantai.",
              },
              {
                name: "Ruang Teh & Lounge Tamu",
                detail:
                  "Area baca dan duduk yang tenang dengan pilihan teh seduh dan kopi lokal tersedia sepanjang hari.",
              },
              {
                name: "Resepsionis & Bantuan 24 Jam",
                detail:
                  "Tim Front Desk kami siap membantu proses kedatangan, permintaan kamar, hingga verifikasi pembayaran.",
              },
              {
                name: "Wi-Fi Cepat & Area Parkir Aman",
                detail:
                  "Koneksi internet stabil di seluruh area kamar dan lobi, dilengkapi area parkir khusus tamu menginap.",
              },
            ].map((item) => (
              <div
                key={item.name}
                className="py-5 sm:border-t sm:border-[#E5E2DA] space-y-1.5"
              >
                <h3 className="text-sm font-semibold text-[var(--slate)]">
                  {item.name}
                </h3>
                <p className="text-sm text-[#5A676A] leading-relaxed">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* 5. KONTAK & FOOTER */}
      <footer
        id="kontak"
        className="bg-[var(--slate)] text-[#D9E3E4] border-t border-[var(--slate-deep)]"
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-3">
            <div className="font-brand text-3xl text-white leading-none">
              Yeoyu
            </div>
            <p className="text-sm text-[#B7C9CA] leading-relaxed max-w-sm">
              Temukan ketenangan di tengah kesibukan. Hotel butik modern dengan
              pelayanan hangat dan reservasi transparan.
            </p>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#95B2B4]">
              Kontak &amp; Reservasi
            </h2>
            <p className="text-[#D9E3E4]">
              Jl. Ketenangan No. 28, Pusat Kota
            </p>
            <p className="font-mono-code text-xs text-[#D9E3E4]">
              Telepon / WhatsApp: +62 21 5500 2828
            </p>
            <p className="text-xs text-[#D9E3E4]">
              Email: reservasi@hotelyeoyu.id
            </p>
            <p className="text-xs text-[#95B2B4]">
              Resepsionis buka 24 jam setiap hari
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#95B2B4]">
              Tautan
            </h2>
            <ul className="space-y-2 text-xs">
              <li>
                <a href="#beranda" className="hover:text-white transition-colors">
                  Beranda
                </a>
              </li>
              <li>
                <a href="#kamar" className="hover:text-white transition-colors">
                  Pilihan Kamar
                </a>
              </li>
              <li>
                <a
                  href="#fasilitas"
                  className="hover:text-white transition-colors"
                >
                  Fasilitas Hotel
                </a>
              </li>
              <li>
                <Link
                  href="/pembayaran"
                  className="hover:text-white transition-colors"
                >
                  Portal Pembayaran Tamu
                </Link>
              </li>
              <li>
                <Link
                  href={staffHref || "/login"}
                  className="text-[#95B2B4] hover:text-white transition-colors"
                >
                  {staffHref ? "Dashboard Staf" : "Login Staf (Admin / Petugas / Manajer)"}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[var(--slate-border)]">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#95B2B4]">
            <span>© {new Date().getFullYear()} Hotel Yeoyu.</span>
            <span>Pemesanan langsung tanpa akun · Pembayaran QRIS &amp; Transfer Bank</span>
          </div>
        </div>
      </footer>

      {/* NATIVE MODAL 1: ROOM DETAIL DIALOG */}
      <dialog
        ref={detailDialogRef}
        aria-labelledby="detail-dialog-title"
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setDetailRoom(null)}
        className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-[4px] border border-[#DDD9D0] bg-white p-0 text-[var(--ink-primary)] shadow-2xl overflow-hidden"
      >
        {detailRoom && (
          <div className="max-h-[88vh] overflow-y-auto">
            <div className="relative aspect-[16/9] bg-[#EAE7DF]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={detailRoom.image}
                alt={detailRoom.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => detailDialogRef.current?.close()}
                aria-label="Tutup detail kamar"
                className="absolute top-3 right-3 rounded-full bg-[#172427]/75 p-2 text-white hover:bg-[#172427] cursor-pointer"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5E2DA] pb-4">
                <div>
                  <h1
                    id="detail-dialog-title"
                    className="font-brand text-3xl text-[var(--slate)] leading-tight"
                  >
                    {detailRoom.title}
                  </h1>
                  <p className="text-xs text-[#6B7678] mt-1">
                    Tipe {detailRoom.room_type} · Lantai {detailRoom.floor} ·{" "}
                    {detailRoom.area_sqm} m² · {detailRoom.bed_type} · Pemandangan{" "}
                    {detailRoom.view_label}
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-mono-code text-lg font-bold text-[var(--slate)]">
                    {formatRupiah(detailRoom.price_per_night)}
                  </div>
                  <div className="text-xs text-[#6B7678]">per malam</div>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-[#4A5759]">
                {detailRoom.description}
              </p>

              <div className="space-y-2.5">
                <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--slate)]">
                  Fasilitas Kamar
                </h2>
                <ul className="grid sm:grid-cols-2 gap-y-2 gap-x-6 text-sm text-[#4A5759]">
                  {detailRoom.facilities.map((fac) => (
                    <li key={fac} className="flex items-center gap-2">
                      <Check
                        aria-hidden="true"
                        className="w-3.5 h-3.5 text-[var(--teal)] shrink-0"
                      />
                      <span>{fac}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {detailRoom.booked_ranges.length > 0 && (
                <div className="rounded-[4px] border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1.5">
                  <div className="text-xs font-semibold text-[var(--slate)]">
                    Tanggal Sudah Terpesan untuk Kamar Ini
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-mono-code text-[#5A676A]">
                    {detailRoom.booked_ranges.map((b, idx) => (
                      <span
                        key={`${b.check_in_date}-${idx}`}
                        className="rounded-[3px] border border-[#DDD9D0] bg-white px-2 py-0.5"
                      >
                        {formatDateId(b.check_in_date)} –{" "}
                        {formatDateId(b.check_out_date)}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-[#E5E2DA] flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-[#5A676A]">
                  Kapasitas maksimal{" "}
                  <strong className="text-[var(--slate)]">
                    {detailRoom.capacity} tamu
                  </strong>
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => detailDialogRef.current?.close()}
                    className="btn-secondary text-xs"
                  >
                    Tutup
                  </button>
                  <button
                    type="button"
                    disabled={!detailRoom.is_bookable}
                    onClick={() => openBookingModal(detailRoom)}
                    className="btn-primary text-xs"
                  >
                    Pilih Kamar Ini
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </dialog>

      {/* NATIVE MODAL 2: GUEST BOOKING DIALOG (NO LOGIN REQUIRED) */}
      <dialog
        ref={bookingDialogRef}
        aria-labelledby="booking-dialog-title"
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={closeBookingModal}
        className="m-auto w-[calc(100%-2rem)] max-w-xl rounded-[4px] border border-[#DDD9D0] bg-white p-0 text-[var(--ink-primary)] shadow-2xl overflow-hidden"
      >
        {bookingRoom && (
          <div className="max-h-[90vh] overflow-y-auto p-6 sm:p-7 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DA] pb-4">
              <div>
                <h1
                  id="booking-dialog-title"
                  className="font-brand text-3xl text-[var(--slate)] leading-tight"
                >
                  {confirmation
                    ? "Pemesanan Berhasil Dicatat"
                    : `Pesan ${bookingRoom.title}`}
                </h1>
                <p className="text-xs text-[#6B7678] mt-1">
                  {confirmation
                    ? "Simpan kode booking Anda dan lanjutkan ke pembayaran."
                    : `${formatRupiah(bookingRoom.price_per_night)} / malam · Maksimal ${bookingRoom.capacity} tamu · Tanpa perlu login`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => bookingDialogRef.current?.close()}
                aria-label="Tutup formulir pemesanan"
                className="p-1.5 rounded-[4px] text-[#6B7678] hover:bg-[#F2F0EA] cursor-pointer"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>

            {confirmation ? (
              <div className="space-y-6 animate-panel-in">
                <div className="rounded-[4px] border border-[var(--soft-teal)] bg-[var(--soft-teal-tint)]/70 p-4 flex items-start gap-3">
                  <CheckCircle2
                    aria-hidden="true"
                    className="w-5 h-5 text-[var(--teal)] shrink-0 mt-0.5"
                  />
                  <div className="space-y-1 text-xs text-[#175e5b]">
                    <div className="font-semibold text-sm">
                      Reservasi Anda sudah masuk ke sistem Hotel Yeoyu.
                    </div>
                    <p>
                      Kamar {confirmation.room_number} telah dikunci untuk
                      tanggal{" "}
                      <strong>
                        {formatDateId(confirmation.check_in_date)} –{" "}
                        {formatDateId(confirmation.check_out_date)}
                      </strong>
                      .
                    </p>
                  </div>
                </div>

                <div className="rounded-[4px] border border-[#E5E2DA] bg-[#FAF9F6] p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] uppercase tracking-[0.08em] text-[#6B7678]">
                      Kode Booking Anda
                    </div>
                    <div className="font-mono-code text-xl font-bold text-[var(--slate)] mt-0.5">
                      {confirmation.booking_code}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyBookingCode(confirmation.booking_code)
                    }
                    className="btn-secondary text-xs py-1.5"
                  >
                    {copiedCode ? (
                      <>
                        <Check
                          aria-hidden="true"
                          className="w-3.5 h-3.5 text-[var(--teal)]"
                        />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>Salin Kode</span>
                      </>
                    )}
                  </button>
                </div>

                <dl className="divide-y divide-[#E5E2DA] border-y border-[#E5E2DA] text-sm">
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#6B7678]">Nama Tamu</dt>
                    <dd className="font-semibold text-[var(--slate)] text-right">
                      {confirmation.guest_name}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#6B7678]">Kontak</dt>
                    <dd className="text-xs text-right">
                      <div className="font-mono-code">
                        {confirmation.guest_phone}
                      </div>
                      <div className="text-[#6B7678]">
                        {confirmation.guest_email}
                      </div>
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#6B7678]">Kamar &amp; Tamu</dt>
                    <dd className="text-right font-medium text-[var(--slate)]">
                      Kamar {confirmation.room_number} ({confirmation.room_type})
                      · {confirmation.guest_count} tamu
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#6B7678]">Durasi</dt>
                    <dd className="tabular-nums text-right">
                      {confirmation.nights} malam
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#6B7678]">Total Tagihan</dt>
                    <dd className="font-mono-code font-bold text-[var(--slate)] text-right">
                      {formatRupiah(confirmation.total_price)}
                    </dd>
                  </div>
                </dl>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => bookingDialogRef.current?.close()}
                    className="btn-secondary text-xs"
                  >
                    Kembali ke Beranda
                  </button>
                  <Link
                    href={confirmation.payment_url}
                    className="btn-primary text-xs"
                  >
                    <span>Lanjut ke Pembayaran (QRIS / Transfer Bank)</span>
                    <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmBooking} className="space-y-5">
                {bookingError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-[4px] border border-[#f5c2c7] bg-[#fdf0f1] px-3.5 py-2.5 text-xs text-[#9b2c2c]"
                  >
                    <AlertCircle
                      aria-hidden="true"
                      className="w-4 h-4 mt-0.5 shrink-0"
                    />
                    <span>{bookingError}</span>
                  </div>
                )}

                <div className="grid sm:grid-cols-3 gap-3.5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="book-checkin"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Check-In
                    </label>
                    <input
                      id="book-checkin"
                      type="date"
                      required
                      autoFocus
                      min={minToday}
                      value={bookCheckIn}
                      onChange={(e) => handleBookCheckInChange(e.target.value)}
                      className="field-input tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="book-checkout"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Check-Out
                    </label>
                    <input
                      id="book-checkout"
                      type="date"
                      required
                      min={addDaysIso(bookCheckIn, 1)}
                      value={bookCheckOut}
                      onChange={(e) => setBookCheckOut(e.target.value)}
                      className="field-input tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="book-guests"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Jumlah Tamu
                    </label>
                    <select
                      id="book-guests"
                      value={bookGuests}
                      onChange={(e) => setBookGuests(Number(e.target.value))}
                      className="field-input"
                    >
                      {Array.from(
                        { length: bookingRoom.capacity },
                        (_, idx) => idx + 1
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n} Orang
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {bookingDateConflict && (
                  <div
                    role="alert"
                    className="rounded-[4px] border border-[#f5c2c7] bg-[#fdf0f1] px-3.5 py-2.5 text-xs text-[#9b2c2c]"
                  >
                    Kamar {bookingRoom.room_number} sudah dipesan tamu lain pada
                    tanggal yang Anda pilih. Silakan pilih tanggal lain.
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="book-name"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="book-name"
                      type="text"
                      required
                      autoComplete="name"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Masukkan nama lengkap tamu"
                      className="field-input"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="book-phone"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Nomor HP / WhatsApp
                    </label>
                    <input
                      id="book-phone"
                      type="tel"
                      required
                      autoComplete="tel"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      className="field-input font-mono-code"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="book-email"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Email
                    </label>
                    <input
                      id="book-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="field-input"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="book-notes"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Permintaan Khusus (opsional)
                    </label>
                    <input
                      id="book-notes"
                      type="text"
                      value={guestNotes}
                      onChange={(e) => setGuestNotes(e.target.value)}
                      placeholder="Misal: perkiraan jam tiba, bantal tambahan"
                      className="field-input"
                    />
                  </div>
                </div>

                {/* Automatic Total Price Box */}
                <div className="rounded-[4px] border border-[#E5E2DA] bg-[#FAF9F6] p-4 flex items-center justify-between gap-4">
                  <div className="text-xs text-[#5A676A] space-y-0.5">
                    <div className="font-semibold text-[var(--slate)]">
                      Ringkasan Biaya
                    </div>
                    <div className="tabular-nums">
                      {formatRupiah(bookingRoom.price_per_night)} ×{" "}
                      {bookingNights} malam
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#6B7678]">Total Harga</div>
                    <div className="font-mono-code text-xl font-bold text-[var(--slate)]">
                      {formatRupiah(bookingTotal)}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => bookingDialogRef.current?.close()}
                    className="btn-secondary"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={
                      submitting || bookingNights < 1 || bookingDateConflict
                    }
                    className="btn-primary"
                  >
                    {submitting ? "Memproses Pesanan..." : "Konfirmasi Pemesanan"}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
