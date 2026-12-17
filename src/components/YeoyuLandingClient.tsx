"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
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

const ROOM_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "Semua Kelas Kamar" },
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

  // Floating Hero Search Bar state (with inline expanded availability results)
  const [checkIn, setCheckIn] = useState(todayIso(0));
  const [checkOut, setCheckOut] = useState(todayIso(1));
  const [roomType, setRoomType] = useState("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [guests, setGuests] = useState("2");
  const [showInlineResults, setShowInlineResults] = useState(false);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [recentBookingCode, setRecentBookingCode] = useState<string | null>(
    null
  );

  // Quick-view Detail Dialog (per room class)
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

  const hasDateFilter = Boolean(checkIn && checkOut && checkOut > checkIn);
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

  // Manage native detail dialog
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

  // Group all real DB rooms by class (Standard, Superior, Deluxe, Suite) — max 4 classes!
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

  const detailClassGroup = useMemo(
    () =>
      detailClassType
        ? allClassGroups.find((g) => g.room_type === detailClassType) || null
        : null,
    [allClassGroups, detailClassType]
  );

  // Filtered classes for the inline hero availability search
  const inlineAvailabilityGroups = useMemo(() => {
    const minG = Number(guests || 1);
    return allClassGroups.filter((g) => {
      if (roomType !== "all" && g.room_type !== roomType) return false;
      if (g.maxCapacity < minG) return false;
      return true;
    });
  }, [allClassGroups, roomType, guests]);

  // Filtered classes for the #kamar section (max 4 class cards, never 33 individual units)
  const filteredClassGroups = useMemo(() => {
    const maxP = maxPrice ? Number(maxPrice) : null;
    const minG = Number(guests || 1);

    return allClassGroups.filter((g) => {
      if (roomType !== "all" && g.room_type !== roomType) return false;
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
  }, [allClassGroups, roomType, maxPrice, guests]);

  const priceBounds = useMemo(() => {
    if (rooms.length === 0) return { min: 0, max: 0 };
    const vals = rooms.map((r) => r.price_per_night);
    return { min: Math.min(...vals), max: Math.max(...vals) };
  }, [rooms]);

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

  async function handleCheckAvailabilitySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setRoomsError("Tanggal check-out harus minimal 1 malam setelah check-in.");
      return;
    }
    await fetchRooms({ ci: checkIn, co: checkOut });
    setShowInlineResults(true);
  }

  function handleCheckAvailabilityFromModal(type: RoomType) {
    setDetailClassType(null);
    setRoomType(type);
    setShowInlineResults(true);
    fetchRooms({ ci: checkIn, co: checkOut });
    document
      .getElementById("cek-ketersediaan")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function resetFilters() {
    setRoomType("all");
    setMaxPrice("");
    setGuests("1");
    setShowInlineResults(false);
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
              Boutique Hotel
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
            <Link
              href={buildBookingHref()}
              className="inline-flex items-center justify-center rounded-[4px] bg-[var(--teal)] px-4 py-2 text-xs font-semibold tracking-[0.03em] text-white hover:bg-[var(--teal-hover)] transition-colors"
            >
              Pesan Sekarang
            </Link>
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
              <Link
                href={buildBookingHref()}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-[4px] bg-[var(--teal)] px-4 py-2 text-xs font-semibold text-white"
              >
                Pesan Sekarang
              </Link>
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
          className="relative min-h-[72vh] lg:min-h-[78vh] flex flex-col justify-end overflow-hidden bg-[#1D2D31]"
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

          <div className="relative z-10 max-w-6xl w-full mx-auto px-5 sm:px-8 pt-24 pb-24 sm:pb-28 space-y-5">
            <h1 className="font-brand text-5xl sm:text-6xl lg:text-[68px] leading-[1.04] tracking-[-0.01em] text-white max-w-2xl">
              Temukan ketenangan di tengah kesibukan.
            </h1>
            <p className="text-sm sm:text-base leading-relaxed text-[#E7ECEB] max-w-xl">
              Hotel Yeoyu menghadirkan ruang inap berarsitektur kayu alami dan
              batu kapur hangat. Cek ketersediaan secara langsung dan pesan
              kamar pilihan Anda tanpa perlu membuat akun.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <a
                href="#kamar"
                className="inline-flex items-center gap-2 rounded-[4px] bg-[var(--teal)] px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--teal-hover)] transition-colors"
              >
                <span>Lihat Kamar</span>
                <ArrowRight aria-hidden="true" className="w-4 h-4" />
              </a>
              <Link
                href={buildBookingHref()}
                className="inline-flex items-center gap-2 rounded-[4px] border border-white/60 bg-white/10 backdrop-blur-xs px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors"
              >
                <span>Pesan Sekarang</span>
              </Link>
            </div>
          </div>
        </section>

        {/* FLOATING AVAILABILITY SEARCH CARD (Bridging Hero & Body + Inline Results Expansion) */}
        <section
          id="cek-ketersediaan"
          aria-label="Cari dan cek ketersediaan kamar"
          className="relative z-20 max-w-6xl mx-auto px-5 sm:px-8 -mt-14"
        >
          <div className="bg-white border border-[#E5E2DA] rounded-[8px] shadow-[0_14px_34px_-18px_rgba(38,59,64,0.22)] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-brand text-2xl text-[var(--slate)]">
                Temukan Kamar Terbaik Anda
              </h2>
              <span className="text-xs text-[#6B7678]">
                Harga langsung dari sistem Hotel Yeoyu · Tanpa login
              </span>
            </div>

            <form
              onSubmit={handleCheckAvailabilitySubmit}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end"
            >
              <div className="lg:col-span-3 space-y-1.5">
                <label
                  htmlFor="hero-checkin"
                  className="block text-xs font-medium text-[#5C696C]"
                >
                  Tanggal Check-In
                </label>
                <input
                  id="hero-checkin"
                  type="date"
                  min={minToday}
                  value={checkIn}
                  onChange={(e) => handleCheckInChange(e.target.value)}
                  className="field-input tabular-nums"
                />
              </div>

              <div className="lg:col-span-3 space-y-1.5">
                <label
                  htmlFor="hero-checkout"
                  className="block text-xs font-medium text-[#5C696C]"
                >
                  Tanggal Check-Out
                </label>
                <input
                  id="hero-checkout"
                  type="date"
                  min={addDaysIso(checkIn, 1)}
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                  className="field-input tabular-nums"
                />
              </div>

              <div className="lg:col-span-2 space-y-1.5">
                <label
                  htmlFor="hero-guests"
                  className="block text-xs font-medium text-[#5C696C]"
                >
                  Jumlah Tamu
                </label>
                <select
                  id="hero-guests"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                  className="field-input"
                >
                  <option value="1">1 Tamu</option>
                  <option value="2">2 Tamu</option>
                  <option value="3">3 Tamu</option>
                  <option value="4">4 Tamu</option>
                </select>
              </div>

              <div className="lg:col-span-2 space-y-1.5">
                <label
                  htmlFor="hero-type"
                  className="block text-xs font-medium text-[#5C696C]"
                >
                  Tipe Kamar
                </label>
                <select
                  id="hero-type"
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value)}
                  className="field-input"
                >
                  {ROOM_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-2">
                <button
                  type="submit"
                  disabled={loadingRooms}
                  className="btn-primary w-full py-2.5 text-xs sm:text-sm"
                >
                  {loadingRooms ? "Mengecek..." : "Cek Ketersediaan"}
                </button>
              </div>
            </form>

            {/* INLINE EXPANDED AVAILABILITY RESULTS (Real-time from TiDB Cloud) */}
            {showInlineResults && (
              <div className="pt-5 border-t border-[#E5E2DA] space-y-4 animate-panel-in">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A676A]">
                  <span>
                    Ketersediaan untuk{" "}
                    <strong className="text-[var(--slate)]">
                      {searchNights} malam
                    </strong>{" "}
                    · {formatDateId(checkIn)} – {formatDateId(checkOut)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowInlineResults(false)}
                    className="text-xs font-medium text-[#6B7678] hover:text-[var(--slate)] cursor-pointer"
                  >
                    Tutup hasil
                  </button>
                </div>

                {inlineAvailabilityGroups.length === 0 ? (
                  <div className="rounded-[6px] border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-4 text-xs text-[#5A676A]">
                    Tidak ada tipe kamar yang cocok dengan jumlah tamu atau
                    filter yang dipilih.
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {inlineAvailabilityGroups.map((grp) => {
                      const remaining = grp.availableRooms.length;
                      const firstAvailable = grp.availableRooms[0];
                      const stayTotal = grp.minPrice * Math.max(1, searchNights);
                      return (
                        <div
                          key={grp.room_type}
                          className="rounded-[6px] border border-[#E5E2DA] bg-[#FAF9F6]/60 p-3.5 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-16 h-16 rounded-[4px] overflow-hidden bg-[#EAE7DF] shrink-0">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={grp.sample.image}
                                alt={`Kamar ${grp.room_type}`}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <div className="font-brand text-lg font-semibold text-[var(--slate)] leading-tight">
                                Kamar {grp.room_type}
                              </div>
                              <span
                                className={`inline-flex items-center rounded-[4px] px-2 py-0.5 text-[10px] font-semibold ${
                                  remaining > 0
                                    ? "bg-[#EAF5F4] text-[#175E5B]"
                                    : "bg-[#FDF0F1] text-[#9B2C2C]"
                                }`}
                              >
                                {remaining > 0
                                  ? `Sisa ${remaining} kamar`
                                  : "Penuh / Perawatan"}
                              </span>
                              <div className="text-[11px] text-[#6B7678] pt-0.5">
                                Total menginap:
                                <div className="font-mono-code text-xs font-bold text-[var(--slate)]">
                                  {formatRupiah(stayTotal)}
                                </div>
                              </div>
                            </div>
                          </div>

                          {firstAvailable ? (
                            <Link
                              href={buildBookingHref({
                                roomId: firstAvailable.id,
                                type: grp.room_type,
                              })}
                              className="btn-primary w-full py-2 text-xs"
                            >
                              Pesan Kamar Ini
                            </Link>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="btn-secondary w-full py-2 text-xs opacity-50 cursor-not-allowed"
                            >
                              Tidak Tersedia
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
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

        {/* 3. PILIHAN KELAS KAMAR (2-COLUMN EDITORIAL SHOWCASE — MAX 4 CLASSES FROM TIDB) */}
        <section
          id="kamar"
          className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-24 border-b border-[#E5E2DA] space-y-10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-xl">
              <h2 className="font-brand text-3xl sm:text-4xl leading-tight text-[var(--slate)]">
                Pilihan Kelas Kamar Hotel Yeoyu
              </h2>
              <p className="text-sm text-[#5A676A] leading-relaxed">
                Pilih kelas kamar yang sesuai dengan kebutuhan Anda terlebih
                dahulu, lalu pilih nomor kamar yang tersedia secara real-time di
                halaman reservasi.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter kelas kamar"
                value={roomType}
                onChange={(e) => setRoomType(e.target.value)}
                className="field-input w-auto bg-white text-xs py-1.5"
              >
                {ROOM_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter batas harga maksimal"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="field-input w-auto bg-white text-xs py-1.5"
              >
                <option value="">
                  Semua Harga
                  {priceBounds.max > 0
                    ? ` (mulai ${formatRupiah(priceBounds.min)})`
                    : ""}
                </option>
                <option value="400000">Maks. Rp 400.000</option>
                <option value="600000">Maks. Rp 600.000</option>
                <option value="1000000">Maks. Rp 1.000.000</option>
                <option value="1500000">Maks. Rp 1.500.000</option>
              </select>

              {(roomType !== "all" || maxPrice || Number(guests) > 1) && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-semibold text-[var(--teal)] hover:underline cursor-pointer"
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
          ) : filteredClassGroups.length === 0 ? (
            <div className="py-16 text-center space-y-4 border border-[#E5E2DA] bg-white px-6">
              <h3 className="font-brand text-2xl text-[var(--slate)]">
                Tidak ada kelas kamar yang sesuai filter
              </h3>
              <p className="text-sm text-[#5A676A] max-w-md mx-auto">
                Ubah kelas kamar, batas harga, atau kapasitas tamu untuk melihat
                pilihan lainnya.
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
            <div className="grid md:grid-cols-2 gap-8">
              {filteredClassGroups.map((group) => {
                const availCount = group.availableRooms.length;
                const isAvailable = availCount > 0;
                const sortedFloors = [...group.floors].sort((a, b) => a - b);
                const floorLabel =
                  sortedFloors.length === 1
                    ? `Lantai ${sortedFloors[0]}`
                    : `Lantai ${sortedFloors[0]}–${sortedFloors[sortedFloors.length - 1]}`;

                return (
                  <article
                    key={group.room_type}
                    className="group bg-white border border-[#E5E2DA] rounded-[8px] overflow-hidden flex flex-col justify-between transition-colors hover:border-[#CFCBC0]"
                  >
                    <div>
                      {/* 2:1 Landscape Editorial Photo */}
                      <div className="relative aspect-[2/1] overflow-hidden bg-[#EAE7DF]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={group.sample.image}
                          alt={`${group.label} — Hotel Yeoyu`}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                        />
                      </div>

                      <div className="p-6 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-brand text-[26px] leading-tight text-[var(--slate)]">
                            {group.label}
                          </h3>
                          <span className="inline-flex items-center gap-1.5 text-xs text-[#6B7678] shrink-0 mt-1.5">
                            <Users aria-hidden="true" className="w-3.5 h-3.5" />
                            <span>Maks. {group.maxCapacity} tamu</span>
                          </span>
                        </div>

                        <p className="text-sm leading-relaxed text-[#4A5759]">
                          {group.sample.description}
                        </p>

                        <p className="text-xs text-[#6B7678]">
                          {floorLabel} · {group.sample.area_sqm} m² ·{" "}
                          {group.sample.bed_type} ·{" "}
                          {group.sample.facilities.slice(0, 3).join(" · ")}
                        </p>

                        <div
                          className={`inline-flex items-center gap-1.5 text-xs font-medium pt-1 ${
                            isAvailable ? "text-[#175e5b]" : "text-[#9b2c2c]"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-2 h-2 rounded-full ${
                              isAvailable ? "bg-[#278c88]" : "bg-[#c53030]"
                            }`}
                          />
                          <span>
                            {isAvailable
                              ? `${availCount} kamar tersedia${
                                  showInlineResults && hasDateFilter
                                    ? " untuk tanggal ini"
                                    : ""
                                }`
                              : "Penuh pada tanggal ini"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-6 py-4 border-t border-[#E5E2DA] bg-[#FAF9F6]/50 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] text-[#6B7678]">
                          Mulai dari
                        </div>
                        <div className="font-mono-code text-base font-bold text-[var(--slate)]">
                          {formatRupiah(group.minPrice)}{" "}
                          <span className="font-sans text-xs font-normal text-[#6B7678]">
                            / malam
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailClassType(group.room_type)}
                          className="rounded-[4px] border border-[#CFCBC0] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--slate)] hover:bg-[#F2F0EA] transition-colors cursor-pointer"
                        >
                          Lihat Detail
                        </button>
                        {isAvailable ? (
                          <Link
                            href={buildBookingHref({
                              type: group.room_type,
                            })}
                            className="rounded-[4px] bg-[var(--teal)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--teal-hover)] transition-colors"
                          >
                            Pilih Kelas
                          </Link>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="rounded-[4px] bg-[var(--teal)] px-4 py-2 text-xs font-semibold text-white opacity-40 cursor-not-allowed"
                          >
                            Penuh
                          </button>
                        )}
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

          <div className="aspect-[16/9] sm:aspect-[21/9] overflow-hidden rounded-[4px] bg-[#EAE7DF]">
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
                  "Tim Front Desk kami siap membantu proses kedatangan, permintaan kamar, hingga panduan check-in.",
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
                <Link
                  href="/pesan"
                  className="hover:text-white transition-colors"
                >
                  Pesan Kamar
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

        <div className="border-t border-[var(--slate-border)]">
          <div className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#95B2B4]">
            <span>© {new Date().getFullYear()} Hotel Yeoyu.</span>
            <span>
              Pemesanan langsung tanpa akun · Pembayaran QRIS &amp; Transfer
              Bank
            </span>
          </div>
        </div>
      </footer>

      {/* NATIVE QUICK-VIEW ROOM CLASS DETAIL DIALOG (Modern Web Guidance) */}
      <dialog
        ref={detailDialogRef}
        aria-labelledby="detail-dialog-title"
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={() => setDetailClassType(null)}
        className="m-auto w-[calc(100%-2rem)] max-w-2xl rounded-[8px] border border-[#DDD9D0] bg-white p-0 text-[var(--ink-primary)] shadow-2xl overflow-hidden"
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

              {/* 3 Spec Pill Badges (Capacity, Bed Type, Room Size) */}
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 font-medium text-[var(--slate)]">
                  <Users
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>Maksimal {detailClassGroup.maxCapacity} tamu</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 font-medium text-[var(--slate)]">
                  <BedDouble
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>{detailClassGroup.sample.bed_type}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 font-medium text-[var(--slate)]">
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

              {/* Available Room Units inside this Class */}
              <div className="rounded-[6px] border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--slate)]">
                    Unit Tersedia ({detailClassGroup.availableRooms.length} kamar)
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
                        className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#CFE4E2] bg-white px-2.5 py-1.5 text-xs font-mono-code font-semibold text-[var(--slate)] hover:border-[var(--teal)] hover:bg-[#EAF5F4] transition-colors"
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

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCheckAvailabilityFromModal(
                        detailClassGroup.room_type
                      )
                    }
                    className="btn-secondary text-xs"
                  >
                    Cek Ketersediaan
                  </button>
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
          </div>
        )}
      </dialog>
    </div>
  );
}
