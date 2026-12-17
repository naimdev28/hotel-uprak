"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  BedDouble,
  Check,
  Maximize2,
  Menu,
  Users,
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

const ROOM_TYPE_ORDER: RoomType[] = ["Standard", "Superior", "Deluxe", "Suite"];

const ROOM_CLASS_LABELS: Record<RoomType, string> = {
  Standard: "Kamar Standard",
  Superior: "Kamar Superior",
  Deluxe: "Kamar Deluxe",
  Suite: "Yeoyu Suite",
};

interface RoomClassGroup {
  room_type: RoomType;
  label: string;
  sample: PublicRoomItem;
  allRooms: PublicRoomItem[];
  availableRooms: PublicRoomItem[];
  minPrice: number;
  maxCapacity: number;
  floors: number[];
}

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

  // Integrated hairline date & availability state
  const [checkIn, setCheckIn] = useState(todayIso(0));
  const [checkOut, setCheckOut] = useState(todayIso(1));
  const [guests, setGuests] = useState("2");
  const [maxPrice, setMaxPrice] = useState("");
  const [availabilityChecked, setAvailabilityChecked] = useState(false);

  // Interactive Featured Room Stage selection
  const [featuredType, setFeaturedType] = useState<RoomType>("Standard");

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [recentBookingCode, setRecentBookingCode] = useState<string | null>(
    null
  );

  // Native Quick-View Detail Dialog (per room class)
  const [detailClassType, setDetailClassType] = useState<RoomType | null>(null);
  const detailDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("yeoyu_recent_booking");
      if (saved) setRecentBookingCode(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const searchNights = computeNights(checkIn, checkOut);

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

  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (detailClassType && !dialog.open) {
      dialog.showModal();
    } else if (!detailClassType && dialog.open) {
      dialog.close();
    }
    return attachSafariLightDismiss(dialog);
  }, [detailClassType]);

  // Group all real DB rooms into at most 4 classes (Standard, Superior, Deluxe, Suite)
  const allClassGroups = useMemo<RoomClassGroup[]>(() => {
    const map = new Map<RoomType, RoomClassGroup>();
    for (const r of rooms) {
      const existing = map.get(r.room_type);
      if (!existing) {
        map.set(r.room_type, {
          room_type: r.room_type,
          label: ROOM_CLASS_LABELS[r.room_type] || `Kamar ${r.room_type}`,
          sample: r,
          allRooms: [r],
          availableRooms: r.is_bookable ? [r] : [],
          minPrice: r.price_per_night,
          maxCapacity: r.capacity,
          floors: [r.floor],
        });
      } else {
        existing.allRooms.push(r);
        if (r.is_bookable) existing.availableRooms.push(r);
        if (r.price_per_night < existing.minPrice) {
          existing.minPrice = r.price_per_night;
        }
        if (r.capacity > existing.maxCapacity) {
          existing.maxCapacity = r.capacity;
        }
        if (!existing.floors.includes(r.floor)) {
          existing.floors.push(r.floor);
        }
      }
    }

    return ROOM_TYPE_ORDER.map((t) => map.get(t)).filter(
      (g): g is RoomClassGroup => Boolean(g)
    );
  }, [rooms]);

  const filteredClassGroups = useMemo(() => {
    const maxP = maxPrice ? Number(maxPrice) : null;
    const minG = Number(guests || 1);

    return allClassGroups.filter((g) => {
      if (
        maxP !== null &&
        !Number.isNaN(maxP) &&
        maxP > 0 &&
        g.minPrice > maxP
      ) {
        return false;
      }
      if (!Number.isNaN(minG) && minG > 1 && g.maxCapacity < minG) {
        return false;
      }
      return true;
    });
  }, [allClassGroups, maxPrice, guests]);

  // Keep active featured class synced with available filtered classes
  const activeStageGroup = useMemo(() => {
    const exact = filteredClassGroups.find((g) => g.room_type === featuredType);
    return exact || filteredClassGroups[0] || allClassGroups[0] || null;
  }, [filteredClassGroups, allClassGroups, featuredType]);

  const detailClassGroup = useMemo(
    () =>
      detailClassType
        ? allClassGroups.find((g) => g.room_type === detailClassType) || null
        : null,
    [allClassGroups, detailClassType]
  );

  const hotelSummary = useMemo(() => {
    const totalUnits = rooms.length;
    const availUnits = rooms.filter((r) => r.is_bookable).length;
    const minPrice =
      rooms.length > 0 ? Math.min(...rooms.map((r) => r.price_per_night)) : 0;
    return {
      classCount: allClassGroups.length,
      totalUnits,
      availUnits,
      minPrice,
    };
  }, [rooms, allClassGroups.length]);

  function buildBookingHref(opts?: { roomId?: number; type?: string }) {
    const qs = new URLSearchParams();
    if (opts?.roomId) qs.set("roomId", String(opts.roomId));
    if (opts?.type && opts.type !== "all") qs.set("type", opts.type);
    if (checkIn) qs.set("checkin", checkIn);
    if (checkOut && checkOut > checkIn) qs.set("checkout", checkOut);
    if (guests) qs.set("guests", guests);
    const q = qs.toString();
    return `/pesan${q ? `?${q}` : ""}`;
  }

  function handleCheckInChange(nextIn: string) {
    setCheckIn(nextIn);
    if (nextIn && (!checkOut || checkOut <= nextIn)) {
      setCheckOut(addDaysIso(nextIn, 1));
    }
  }

  async function handleAvailabilitySearch(e: React.FormEvent) {
    e.preventDefault();
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setRoomsError("Tanggal check-out harus minimal 1 malam setelah check-in.");
      return;
    }
    await fetchRooms({ ci: checkIn, co: checkOut });
    setAvailabilityChecked(true);
  }

  function resetFilters() {
    setMaxPrice("");
    setGuests("1");
    setAvailabilityChecked(false);
  }

  const stageFloorsLabel = useMemo(() => {
    if (!activeStageGroup) return "-";
    const sorted = [...activeStageGroup.floors].sort((a, b) => a - b);
    if (sorted.length === 1) return `Lantai ${sorted[0]}`;
    return `Lantai ${sorted[0]}–${sorted[sorted.length - 1]}`;
  }, [activeStageGroup]);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[var(--ink-primary)] selection:bg-[#B9DEDA] selection:text-[#172427]">
      <a
        href="#kamar"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[4px] focus:bg-[var(--slate)] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Langsung ke koleksi kamar
      </a>

      {/* SLIM UTILITY BAR */}
      <div className="bg-[var(--slate)] text-[#C2D3D4]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 h-9 flex items-center justify-between gap-4 text-[11px]">
          <div className="flex items-center gap-5 min-w-0">
            <span className="truncate">Jl. Ketenangan No. 28, Pusat Kota</span>
            <span className="hidden sm:inline font-mono-code tabular-nums">
              +62 21 5500 2828
            </span>
          </div>
          <div className="flex items-center gap-5 shrink-0">
            <span className="hidden md:inline font-mono-code tabular-nums">
              Check-In 14:00 · Check-Out 12:00 WIB
            </span>
            <span className="text-[#B9DEDA]">Resepsionis 24 Jam</span>
          </div>
        </div>
      </div>

      {/* MINIMALIST EDITORIAL HEADER */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E3DFD7]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 h-[74px] flex items-center justify-between gap-6">
          <a
            href="#beranda"
            className="flex items-baseline gap-3 text-[var(--slate)]"
          >
            <span className="font-brand text-[32px] leading-none tracking-[0.06em]">
              Yeoyu
            </span>
            <span className="hidden sm:inline text-[10px] uppercase tracking-[0.24em] text-[#6B7678]">
              Sanctuary Hotel
            </span>
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-9 text-[13px] font-medium text-[#4A5759]"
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

          <div className="hidden md:flex items-center gap-6">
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
            <Link
              href={buildBookingHref()}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-[var(--slate)] px-4 py-2.5 text-xs font-semibold tracking-[0.04em] text-white hover:bg-[var(--teal)] transition-colors"
            >
              <span>Pesan Sekarang</span>
              <ArrowUpRight aria-hidden="true" className="w-3.5 h-3.5" />
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Tutup navigasi" : "Buka navigasi"}
            aria-expanded={mobileMenuOpen}
            className="md:hidden p-2 rounded-[3px] border border-[#DDD9D0] text-[var(--slate)] cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X aria-hidden="true" className="w-4 h-4" />
            ) : (
              <Menu aria-hidden="true" className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E3DFD7] bg-[#FAF9F6] px-5 py-5 space-y-4">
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
            <div className="pt-3 border-t border-[#E3DFD7] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-xs text-[#5A676A]">
                <Link
                  href={
                    recentBookingCode
                      ? `/pembayaran/${encodeURIComponent(recentBookingCode)}`
                      : "/pembayaran"
                  }
                  className="hover:text-[var(--slate)]"
                >
                  Cek Pesanan
                </Link>
                <Link
                  href={staffHref || "/login"}
                  className="hover:text-[var(--slate)]"
                >
                  {staffHref ? "Dashboard Staf" : "Login Staf"}
                </Link>
              </div>
              <Link
                href={buildBookingHref()}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-[2px] bg-[var(--slate)] px-4 py-2 text-xs font-semibold text-white"
              >
                Pesan Sekarang
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Quick Return Banner for Guests Who Already Booked */}
      {recentBookingCode && (
        <div className="bg-[#EAF5F4] border-b border-[#B9DEDA] text-[#175E5B]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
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
        {/* 1. ASYMMETRIC ARCHITECTURAL SPLIT HERO (Warm Alabaster Left | Tall Framed Photo Right) */}
        <section
          id="beranda"
          className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 pt-10 pb-14 lg:pt-14 lg:pb-20"
        >
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            {/* Left Editorial Typography & Integrated Hairline Booking Strip */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-10 py-2">
              <div className="space-y-6">
                <h1 className="font-brand text-5xl sm:text-6xl lg:text-[64px] leading-[1.03] tracking-[-0.015em] text-[var(--slate)] text-balance">
                  Ruang tenang di antara riuhnya kota.
                </h1>
                <p className="text-sm sm:text-[15px] leading-[1.8] text-[#4A5759] max-w-[46ch]">
                  Hotel Yeoyu memadukan keteduhan kayu ek alami, batu kapur
                  hangat, dan ritme pelayanan yang tidak tergesa. Pilih kelas
                  kamar secara real-time dan selesaikan pemesanan tanpa akun.
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <Link
                    href={buildBookingHref()}
                    className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--teal)] px-6 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--teal-hover)] transition-colors"
                  >
                    <span>Pesan Sekarang</span>
                    <ArrowRight aria-hidden="true" className="w-4 h-4" />
                  </Link>
                  <a
                    href="#kamar"
                    className="inline-flex items-center gap-2 rounded-[2px] border border-[#CFCBC0] bg-transparent px-5 py-3 text-xs sm:text-sm font-semibold text-[var(--slate)] hover:border-[var(--slate)] transition-colors"
                  >
                    <span>Lihat Kelas Kamar</span>
                  </a>
                </div>

                {/* Inline Booking Promise Row */}
                <dl className="grid grid-cols-3 gap-4 pt-6 border-t border-[#E3DFD7]">
                  <div>
                    <dt className="text-[11px] text-[#6B7678]">Mulai dari</dt>
                    <dd className="mt-1 font-mono-code text-sm font-bold text-[var(--slate)] tabular-nums">
                      {hotelSummary.minPrice > 0
                        ? formatRupiah(hotelSummary.minPrice)
                        : "-"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#6B7678]">Kamar siap</dt>
                    <dd className="mt-1 font-mono-code text-sm font-bold text-[var(--slate)] tabular-nums">
                      {hotelSummary.availUnits} / {hotelSummary.totalUnits}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#6B7678]">Pembayaran</dt>
                    <dd className="mt-1 text-sm font-semibold text-[var(--slate)]">
                      QRIS &amp; Bank
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Integrated Hairline Date Check Bar (Zero Floating Box) */}
              <form
                id="cek-ketersediaan"
                onSubmit={handleAvailabilitySearch}
                className="pt-6 border-t border-[#DCD7CD] space-y-4"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--slate)]">
                    Cek Ketersediaan Tanggal
                  </h2>
                  <span className="font-mono-code text-[11px] text-[#6B7678] tabular-nums">
                    {searchNights > 0 ? `${searchNights} malam` : "Pilih tanggal"}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor="hero-checkin"
                      className="block text-[11px] text-[#6B7678]"
                    >
                      Check-In
                    </label>
                    <input
                      id="hero-checkin"
                      type="date"
                      min={minToday}
                      value={checkIn}
                      onChange={(e) => handleCheckInChange(e.target.value)}
                      className="w-full border-b border-[#CFCBC0] bg-transparent py-1.5 text-xs font-medium text-[var(--slate)] tabular-nums focus:border-[var(--teal)] focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="hero-checkout"
                      className="block text-[11px] text-[#6B7678]"
                    >
                      Check-Out
                    </label>
                    <input
                      id="hero-checkout"
                      type="date"
                      min={addDaysIso(checkIn, 1)}
                      value={checkOut}
                      onChange={(e) => setCheckOut(e.target.value)}
                      className="w-full border-b border-[#CFCBC0] bg-transparent py-1.5 text-xs font-medium text-[var(--slate)] tabular-nums focus:border-[var(--teal)] focus:outline-none"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-1 space-y-1">
                    <label
                      htmlFor="hero-guests"
                      className="block text-[11px] text-[#6B7678]"
                    >
                      Tamu
                    </label>
                    <select
                      id="hero-guests"
                      value={guests}
                      onChange={(e) => setGuests(e.target.value)}
                      className="w-full border-b border-[#CFCBC0] bg-transparent py-1.5 text-xs font-medium text-[var(--slate)] focus:border-[var(--teal)] focus:outline-none"
                    >
                      <option value="1">1 Tamu</option>
                      <option value="2">2 Tamu</option>
                      <option value="3">3 Tamu</option>
                      <option value="4">4 Tamu</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={loadingRooms}
                    className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--slate)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--teal)] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <span>
                      {loadingRooms ? "Memeriksa..." : "Periksa Ketersediaan"}
                    </span>
                    <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
                  </button>
                  {availabilityChecked && (
                    <button
                      type="button"
                      onClick={() => setAvailabilityChecked(false)}
                      className="text-xs text-[#6B7678] hover:text-[var(--slate)] cursor-pointer"
                    >
                      Tutup hasil
                    </button>
                  )}
                </div>
              </form>
            </div>

            {/* Right Architectural Photo Collage */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 sm:grid-rows-2 gap-3 flex-1 sm:min-h-[520px] lg:min-h-[620px]">
                {/* Main Hero Photograph */}
                <div className="relative col-span-2 sm:row-span-2 aspect-[4/3] sm:aspect-auto overflow-hidden bg-[#EAE7DF]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/images/yeoyu/hero-hotel.jpg"
                    alt="Fasad kayu alami dan kolam refleksi Hotel Yeoyu di pagi hari"
                    fetchPriority="high"
                    className="absolute inset-0 w-full h-full object-cover object-center"
                  />
                  <div className="absolute left-4 bottom-4 right-4 sm:right-auto bg-[#172427]/80 backdrop-blur-sm text-white px-4 py-3 rounded-[2px] space-y-0.5">
                    <div className="text-[11px] text-[#B9DEDA]">
                      Tersedia untuk malam ini
                    </div>
                    <div className="font-brand text-2xl leading-none">
                      {hotelSummary.availUnits} kamar ·{" "}
                      {hotelSummary.classCount} kelas
                    </div>
                  </div>
                </div>

                {/* Two Stacked Room Class Tiles (real classes & prices) */}
                {(["Suite", "Deluxe"] as RoomType[]).map((type) => {
                  const grp = allClassGroups.find((g) => g.room_type === type);
                  const img =
                    type === "Suite"
                      ? "/images/yeoyu/room-suite.jpg"
                      : "/images/yeoyu/room-deluxe.jpg";
                  return (
                    <Link
                      key={type}
                      href={buildBookingHref({ type })}
                      className="group relative aspect-square sm:aspect-auto overflow-hidden bg-[#EAE7DF]"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={grp?.sample.image || img}
                        alt={`${ROOM_CLASS_LABELS[type]} Hotel Yeoyu`}
                        className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#172427]/85 to-transparent px-3.5 pt-8 pb-3 text-white">
                        <div className="font-brand text-xl leading-none">
                          {ROOM_CLASS_LABELS[type]}
                        </div>
                        {grp && (
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#D9E3E4]">
                            <span className="font-mono-code tabular-nums">
                              {formatRupiah(grp.minPrice)}/mlm
                            </span>
                            <ArrowUpRight
                              aria-hidden="true"
                              className="w-3.5 h-3.5 opacity-70 group-hover:opacity-100 transition-opacity"
                            />
                          </div>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* Quiet Architectural Caption Line (Real-time TiDB Snapshot) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#5A676A]">
                <span>Hotel Yeoyu · Jl. Ketenangan No. 28</span>
                <span className="font-mono-code tabular-nums text-[var(--slate)]">
                  {hotelSummary.classCount} kelas · {hotelSummary.availUnits}{" "}
                  kamar siap
                  {hotelSummary.minPrice > 0
                    ? ` · mulai ${formatRupiah(hotelSummary.minPrice)}/mlm`
                    : ""}
                </span>
              </div>
            </div>
          </div>

          {/* Inline Hairline Availability Ledger (Expands Cleanly Below Hero When Checked) */}
          {availabilityChecked && (
            <div className="mt-10 pt-8 border-t border-[#DCD7CD] space-y-5 animate-panel-in">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-sm text-[#4A5759]">
                  Ketersediaan real-time untuk{" "}
                  <strong className="text-[var(--slate)]">
                    {formatDateId(checkIn)} – {formatDateId(checkOut)}
                  </strong>{" "}
                  ({searchNights} malam · {guests} tamu)
                </p>
                <a
                  href="#kamar"
                  className="text-xs font-semibold text-[var(--teal)] hover:underline"
                >
                  Bandingkan fasilitas kamar ↓
                </a>
              </div>

              {filteredClassGroups.length === 0 ? (
                <div className="py-6 text-sm text-[#5A676A]">
                  Tidak ada kelas kamar yang sesuai dengan jumlah tamu dipilih.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E3DFD7] border-y border-[#E3DFD7] bg-white">
                  {filteredClassGroups.map((grp) => {
                    const remaining = grp.availableRooms.length;
                    const stayTotal = grp.minPrice * Math.max(1, searchNights);
                    return (
                      <div
                        key={grp.room_type}
                        className="p-5 flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-brand text-2xl text-[var(--slate)] leading-none">
                              {grp.label}
                            </span>
                          </div>
                          <div
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              remaining > 0
                                ? "text-[#175E5B]"
                                : "text-[#9B2C2C]"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-full ${
                                remaining > 0 ? "bg-[#278C88]" : "bg-[#C53030]"
                              }`}
                            />
                            <span>
                              {remaining > 0
                                ? `${remaining} unit tersedia`
                                : "Penuh pada tanggal ini"}
                            </span>
                          </div>
                          <div className="pt-1">
                            <div className="text-[11px] text-[#6B7678]">
                              Estimasi {searchNights} malam
                            </div>
                            <div className="font-mono-code text-sm font-bold text-[var(--slate)] tabular-nums">
                              {formatRupiah(stayTotal)}
                            </div>
                          </div>
                        </div>

                        {remaining > 0 ? (
                          <Link
                            href={buildBookingHref({ type: grp.room_type })}
                            className="inline-flex items-center justify-between border-t border-[#ECE9E2] pt-3 text-xs font-semibold text-[var(--teal)] hover:text-[var(--slate)] transition-colors"
                          >
                            <span>Pilih Kelas Ini</span>
                            <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
                          </Link>
                        ) : (
                          <span className="border-t border-[#ECE9E2] pt-3 text-xs text-[#8C9698]">
                            Tidak tersedia
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 2. DEEP SLATE ARCHITECTURAL MANIFESTO BAND */}
        <section className="bg-[var(--slate)] text-[#E6EEEF]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-20 space-y-12">
            <div className="grid lg:grid-cols-12 gap-8 lg:gap-14 items-end">
              <div className="lg:col-span-7">
                <h2 className="font-brand text-3xl sm:text-5xl leading-[1.12] text-white text-balance">
                  <em>Yeoyu</em> berarti memberi ruang bagi waktu untuk melambat.
                </h2>
              </div>
              <div className="lg:col-span-5">
                <p className="text-sm leading-[1.8] text-[#C2D3D4]">
                  Setiap detail di Hotel Yeoyu disusun tanpa hiasan berlebih —
                  pencahayaan pagi yang lapang, akustik ruang yang tenang, dan
                  proses kedatangan yang ringkas dari pemilihan kamar hingga
                  e-voucher check-in.
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-8 pt-8 border-t border-[#3B555B]">
              <div className="space-y-1">
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#95B2B4]">
                  Waktu Kedatangan
                </dt>
                <dd className="font-mono-code text-base font-medium text-white tabular-nums">
                  Check-In 14:00 · Check-Out 12:00 WIB
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#95B2B4]">
                  Layanan Resepsionis
                </dt>
                <dd className="text-base font-medium text-white">
                  Front Desk 24 Jam &amp; Check-In Cepat
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#95B2B4]">
                  Reservasi &amp; Pembayaran
                </dt>
                <dd className="text-base font-medium text-white">
                  Tanpa Akun · QRIS &amp; Transfer Bank
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* 3. INTERACTIVE EDITORIAL ROOM STAGE (#kamar — NOT a 2x2 Boxed Card Grid!) */}
        <section
          id="kamar"
          className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 space-y-10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-[#E3DFD7] pb-6">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-brand text-4xl sm:text-5xl leading-[1.08] text-[var(--slate)]">
                Koleksi Kelas Kamar
              </h2>
              <p className="text-sm text-[#5A676A] leading-relaxed">
                Pilih kelas kamar di bawah untuk melihat ruang, fasilitas, dan
                tarif real-time. Nomor kamar yang tersedia akan dipilih di tahap
                reservasi.
              </p>
            </div>

            {/* Subtle Filter Controls */}
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-2 text-[#5A676A]">
                <span>Harga:</span>
                <select
                  aria-label="Filter batas harga maksimal"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="border-b border-[#CFCBC0] bg-transparent py-1 text-xs font-medium text-[var(--slate)] focus:border-[var(--teal)] focus:outline-none"
                >
                  <option value="">Semua Tarif</option>
                  <option value="400000">Maks. Rp 400.000</option>
                  <option value="600000">Maks. Rp 600.000</option>
                  <option value="1000000">Maks. Rp 1.000.000</option>
                  <option value="1500000">Maks. Rp 1.500.000</option>
                </select>
              </label>

              <label className="flex items-center gap-2 text-[#5A676A]">
                <span>Kapasitas:</span>
                <select
                  aria-label="Filter kapasitas tamu"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  className="border-b border-[#CFCBC0] bg-transparent py-1 text-xs font-medium text-[var(--slate)] focus:border-[var(--teal)] focus:outline-none"
                >
                  <option value="1">Min. 1 Tamu</option>
                  <option value="2">Min. 2 Tamu</option>
                  <option value="3">Min. 3 Tamu</option>
                  <option value="4">Min. 4 Tamu</option>
                </select>
              </label>

              {(maxPrice || Number(guests) > 1) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-semibold text-[var(--teal)] hover:underline cursor-pointer"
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

          {allClassGroups.length === 0 ? (
            <div className="py-16 text-center space-y-3 border border-dashed border-[#D8D5CC] bg-white px-6">
              <h3 className="font-brand text-2xl text-[var(--slate)]">
                Daftar Kamar Belum Tersedia
              </h3>
              <p className="text-sm text-[#5A676A] max-w-md mx-auto">
                Saat ini belum ada unit kamar yang didaftarkan oleh pengelola
                hotel.
              </p>
            </div>
          ) : filteredClassGroups.length === 0 || !activeStageGroup ? (
            <div className="py-16 text-center space-y-4 border border-[#E3DFD7] bg-white px-6">
              <h3 className="font-brand text-2xl text-[var(--slate)]">
                Tidak ada kelas kamar yang sesuai filter
              </h3>
              <p className="text-sm text-[#5A676A] max-w-md mx-auto">
                Sesuaikan batas harga atau jumlah tamu untuk melihat kelas kamar
                lainnya.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="btn-secondary text-xs"
              >
                Tampilkan Semua Kelas
              </button>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Horizontal 4-Class Editorial Switcher Strip */}
              <div
                role="tablist"
                aria-label="Pilih kelas kamar untuk ditampilkan"
                className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#DCD7CD] divide-y lg:divide-y-0 divide-x divide-[#E3DFD7]"
              >
                {filteredClassGroups.map((grp) => {
                  const isActive =
                    grp.room_type === activeStageGroup.room_type;
                  const availCount = grp.availableRooms.length;
                  return (
                    <button
                      key={grp.room_type}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setFeaturedType(grp.room_type)}
                      className={`text-left px-5 py-4 transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[var(--slate)] text-white"
                          : "bg-white text-[var(--slate)] hover:bg-[#F3F1EB]"
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-brand text-2xl leading-tight">
                          {grp.room_type}
                        </span>
                        <span
                          className={`font-mono-code text-[11px] tabular-nums ${
                            isActive ? "text-[#B9DEDA]" : "text-[#175E5B]"
                          }`}
                        >
                          {availCount > 0 ? `${availCount} siap` : "Penuh"}
                        </span>
                      </div>
                      <div
                        className={`mt-1.5 flex items-center justify-between text-xs ${
                          isActive ? "text-[#CBD9DA]" : "text-[#6B7678]"
                        }`}
                      >
                        <span className="font-mono-code tabular-nums">
                          {formatRupiah(grp.minPrice)}/mlm
                        </span>
                        <span>Maks. {grp.maxCapacity} org</span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Large Editorial Featured Room Stage */}
              <article className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                {/* 7-Col Architectural Room Photograph */}
                <div className="lg:col-span-7 overflow-hidden bg-[#EAE7DF] aspect-[16/10]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={activeStageGroup.room_type}
                    src={activeStageGroup.sample.image}
                    alt={`${activeStageGroup.label} — Hotel Yeoyu`}
                    className="w-full h-full object-cover animate-panel-in"
                  />
                </div>

                {/* 5-Col Unboxed Editorial Spec Column */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-brand text-4xl text-[var(--slate)] leading-none">
                        {activeStageGroup.label}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          activeStageGroup.availableRooms.length > 0
                            ? "text-[#175E5B]"
                            : "text-[#9B2C2C]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-2 h-2 rounded-full ${
                            activeStageGroup.availableRooms.length > 0
                              ? "bg-[#278C88]"
                              : "bg-[#C53030]"
                          }`}
                        />
                        <span>
                          {activeStageGroup.availableRooms.length > 0
                            ? `${activeStageGroup.availableRooms.length} kamar tersedia`
                            : "Penuh pada tanggal ini"}
                        </span>
                      </span>
                    </div>

                    <p className="text-sm leading-[1.8] text-[#4A5759]">
                      {activeStageGroup.sample.description}
                    </p>
                  </div>

                  {/* Clean Hairline Spec Ledger */}
                  <dl className="grid grid-cols-2 gap-y-4 gap-x-6 py-5 border-y border-[#E3DFD7] text-xs">
                    <div>
                      <dt className="text-[#6B7678]">Luas Ruang</dt>
                      <dd className="mt-0.5 font-semibold text-[var(--slate)]">
                        {activeStageGroup.sample.area_sqm} m²
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7678]">Kapasitas</dt>
                      <dd className="mt-0.5 font-semibold text-[var(--slate)]">
                        Maksimal {activeStageGroup.maxCapacity} tamu
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7678]">Tempat Tidur</dt>
                      <dd className="mt-0.5 font-semibold text-[var(--slate)]">
                        {activeStageGroup.sample.bed_type}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7678]">Lokasi Unit</dt>
                      <dd className="mt-0.5 font-semibold text-[var(--slate)]">
                        {stageFloorsLabel} · {activeStageGroup.sample.view_label}
                      </dd>
                    </div>
                  </dl>

                  {/* Compact Facility Highlights */}
                  <ul className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs text-[#4A5759]">
                    {activeStageGroup.sample.facilities
                      .slice(0, 6)
                      .map((fac) => (
                        <li key={fac} className="flex items-center gap-2">
                          <Check
                            aria-hidden="true"
                            className="w-3.5 h-3.5 text-[var(--teal)] shrink-0"
                          />
                          <span className="truncate">{fac}</span>
                        </li>
                      ))}
                  </ul>

                  {/* Price & Actions */}
                  <div className="pt-4 border-t border-[#E3DFD7] flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <div className="text-[11px] text-[#6B7678]">
                        Tarif mulai dari
                      </div>
                      <div className="font-mono-code text-xl font-bold text-[var(--slate)] tabular-nums">
                        {formatRupiah(activeStageGroup.minPrice)}{" "}
                        <span className="font-sans text-xs font-normal text-[#6B7678]">
                          / malam
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setDetailClassType(activeStageGroup.room_type)
                        }
                        className="rounded-[2px] border border-[#CFCBC0] bg-transparent px-4 py-2.5 text-xs font-semibold text-[var(--slate)] hover:border-[var(--slate)] transition-colors cursor-pointer"
                      >
                        Lihat Detail
                      </button>
                      {activeStageGroup.availableRooms.length > 0 ? (
                        <Link
                          href={buildBookingHref({
                            type: activeStageGroup.room_type,
                          })}
                          className="inline-flex items-center gap-1.5 rounded-[2px] bg-[var(--teal)] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[var(--teal-hover)] transition-colors"
                        >
                          <span>Pilih Kelas Ini</span>
                          <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="rounded-[2px] bg-[var(--teal)] px-5 py-2.5 text-xs font-semibold text-white opacity-40 cursor-not-allowed"
                        >
                          Penuh
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            </div>
          )}
        </section>

        {/* 4. ASYMMETRIC SANCTUARY & FACILITIES (#fasilitas) */}
        <section
          id="fasilitas"
          className="border-t border-[#E3DFD7] bg-[#F3F0E9]"
        >
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-7 overflow-hidden bg-[#E5E0D5] aspect-[4/3]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/yeoyu/facility-sanctuary.jpg"
                alt="Kolam renang terbuka dan paviliun kayu tenang di Hotel Yeoyu"
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="lg:col-span-5 space-y-8">
              <div className="space-y-3">
                <h2 className="font-brand text-4xl leading-[1.1] text-[var(--slate)]">
                  Ruang jeda di luar kamar Anda.
                </h2>
                <p className="text-sm leading-[1.8] text-[#4A5759]">
                  Setiap area bersama di Hotel Yeoyu dirancang dengan pencahayaan
                  lembut dan ketenangan akustik agar waktu istirahat tetap utuh.
                </p>
              </div>

              <div className="divide-y divide-[#DCD7CD] border-y border-[#DCD7CD]">
                {[
                  {
                    name: "Kolam Renang & Paviliun Terbuka",
                    detail:
                      "Buka setiap hari pukul 06:00 – 20:00 WIB dengan dek kayu alami dan taman teduh.",
                  },
                  {
                    name: "Ruang Teh & Lounge Baca",
                    detail:
                      "Sajian teh seduh dan kopi lokal pilihan tersedia sepanjang hari di area lounge tenang.",
                  },
                  {
                    name: "Resepsionis & Concierge 24 Jam",
                    detail:
                      "Tim Front Desk siap membantu check-in cepat, penitipan bagasi, dan kebutuhan kamar.",
                  },
                  {
                    name: "Wi-Fi Stabil & Parkir Khusus Tamu",
                    detail:
                      "Koneksi cepat di seluruh lantai kamar serta area parkir terjaga tanpa biaya tambahan.",
                  },
                ].map((item) => (
                  <div key={item.name} className="py-4 space-y-1">
                    <h3 className="text-sm font-semibold text-[var(--slate)]">
                      {item.name}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#5A676A]">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 5. QUIET DIRECT-BOOKING CLOSING INVITATION */}
        <section className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 sm:py-20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-t border-[#DCD7CD] pt-10">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-brand text-3xl sm:text-5xl leading-[1.08] text-[var(--slate)]">
                Jadwalkan waktu istirahat Anda di Hotel Yeoyu.
              </h2>
              <p className="text-sm text-[#5A676A]">
                Pilih kelas kamar, tentukan nomor unit yang tersedia, dan
                dapatkan E-Voucher Check-In segera setelah pembayaran selesai.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href={buildBookingHref()}
                className="inline-flex items-center gap-2 rounded-[2px] bg-[var(--teal)] px-6 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--teal-hover)] transition-colors"
              >
                <span>Mulai Reservasi</span>
                <ArrowRight aria-hidden="true" className="w-4 h-4" />
              </Link>
              <Link
                href="/pembayaran"
                className="rounded-[2px] border border-[#CFCBC0] px-5 py-3 text-xs sm:text-sm font-semibold text-[var(--slate)] hover:border-[var(--slate)] transition-colors"
              >
                Cek Pesanan
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* 6. KONTAK & ARCHITECTURAL FOOTER */}
      <footer
        id="kontak"
        className="bg-[var(--slate)] text-[#D9E3E4] border-t border-[var(--slate-deep)]"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-16 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-3">
            <div className="font-brand text-4xl text-white leading-none tracking-[0.04em]">
              Yeoyu
            </div>
            <p className="text-sm text-[#B7C9CA] leading-relaxed max-w-sm">
              Hotel butik modern dengan ketenangan arsitektur kayu alami,
              pelayanan sigap, dan pemesanan online transparan.
            </p>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#95B2B4]">
              Kontak &amp; Lokasi
            </h2>
            <p className="text-[#D9E3E4]">Jl. Ketenangan No. 28, Pusat Kota</p>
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
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#95B2B4]">
              Navigasi
            </h2>
            <ul className="space-y-2 text-xs">
              <li>
                <a href="#beranda" className="hover:text-white transition-colors">
                  Beranda
                </a>
              </li>
              <li>
                <a href="#kamar" className="hover:text-white transition-colors">
                  Koleksi Kelas Kamar
                </a>
              </li>
              <li>
                <Link
                  href="/pesan"
                  className="hover:text-white transition-colors"
                >
                  Halaman Reservasi
                </Link>
              </li>
              <li>
                <Link
                  href="/pembayaran"
                  className="hover:text-white transition-colors"
                >
                  Cek Pesanan &amp; E-Voucher
                </Link>
              </li>
              <li>
                <Link
                  href={staffHref || "/login"}
                  className="text-[#95B2B4] hover:text-white transition-colors"
                >
                  {staffHref
                    ? "Dashboard Staf"
                    : "Login Staf (Admin / Petugas / Manajer)"}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-[#364F55]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#95B2B4]">
            <span>© {new Date().getFullYear()} Hotel Yeoyu.</span>
            <span>
              Pemesanan langsung tanpa akun · Pembayaran QRIS &amp; Transfer
              Bank
            </span>
          </div>
        </div>
      </footer>

      {/* NATIVE QUICK-VIEW ROOM CLASS DETAIL DIALOG */}
      <dialog
        ref={detailDialogRef}
        aria-labelledby="detail-dialog-title"
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setDetailClassType(null)}
        className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-[4px] border border-[#DDD9D0] bg-white p-0 text-[var(--ink-primary)] shadow-2xl overflow-hidden"
      >
        {detailClassGroup && (
          <div className="max-h-[88vh] overflow-y-auto">
            <div className="relative aspect-[16/9] bg-[#EAE7DF]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={detailClassGroup.sample.image}
                alt={detailClassGroup.label}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => detailDialogRef.current?.close()}
                aria-label="Tutup detail kelas kamar"
                className="absolute top-3 right-3 rounded-full bg-[#172427]/75 p-2 text-white hover:bg-[#172427] cursor-pointer"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 sm:p-7 space-y-5">
              <div className="space-y-2">
                <h1
                  id="detail-dialog-title"
                  className="font-brand text-3xl text-[var(--slate)] leading-tight"
                >
                  {detailClassGroup.label}
                </h1>
                <p className="text-sm leading-relaxed text-[#4A5759]">
                  {detailClassGroup.sample.description}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 font-medium text-[var(--slate)]">
                  <Users
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>Maksimal {detailClassGroup.maxCapacity} tamu</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 font-medium text-[var(--slate)]">
                  <BedDouble
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>{detailClassGroup.sample.bed_type}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 font-medium text-[var(--slate)]">
                  <Maximize2
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>{detailClassGroup.sample.area_sqm} m²</span>
                </span>
              </div>

              <div className="space-y-2.5 pt-1">
                <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--slate)]">
                  Fasilitas Kamar
                </h2>
                <ul className="grid sm:grid-cols-2 gap-y-2 gap-x-6 text-sm text-[#4A5759]">
                  {detailClassGroup.sample.facilities.map((fac) => (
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

              <div className="rounded-[4px] border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--slate)]">
                    Unit Tersedia ({detailClassGroup.availableRooms.length}{" "}
                    kamar)
                  </span>
                  <span className="text-[#6B7678]">
                    Klik nomor kamar untuk langsung pesan
                  </span>
                </div>
                {detailClassGroup.availableRooms.length === 0 ? (
                  <p className="text-xs text-[#9b2c2c]">
                    Semua kamar kelas ini sedang terisi pada tanggal yang
                    dipilih.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {detailClassGroup.availableRooms.map((unit) => (
                      <Link
                        key={unit.id}
                        href={buildBookingHref({
                          roomId: unit.id,
                          type: detailClassGroup.room_type,
                        })}
                        onClick={() => detailDialogRef.current?.close()}
                        className="inline-flex items-center gap-1.5 rounded-[3px] border border-[#CFE4E2] bg-white px-2.5 py-1.5 text-xs font-mono-code font-semibold text-[var(--slate)] hover:border-[var(--teal)] hover:bg-[#EAF5F4] transition-colors"
                      >
                        <span>No. {unit.room_number}</span>
                        <span className="font-sans text-[10px] font-normal text-[#6B7678]">
                          Lt.{unit.floor}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#E5E2DA] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-[#6B7678]">Mulai dari</div>
                  <div className="font-mono-code text-lg font-bold text-[var(--slate)]">
                    {formatRupiah(detailClassGroup.minPrice)}{" "}
                    <span className="font-sans text-xs font-normal text-[#6B7678]">
                      / malam
                    </span>
                  </div>
                </div>

                {detailClassGroup.availableRooms.length > 0 ? (
                  <Link
                    href={buildBookingHref({
                      type: detailClassGroup.room_type,
                    })}
                    onClick={() => detailDialogRef.current?.close()}
                    className="btn-primary text-xs"
                  >
                    <span>Pilih Kelas Ini</span>
                    <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="btn-primary text-xs opacity-45 cursor-not-allowed"
                  >
                    Tidak Tersedia
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
