"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BedDouble,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  DoorOpen,
  ExternalLink,
  FileText,
  Layers,
  LogIn,
  LogOut,
  Plus,
  Printer,
  Search,
  Sparkles,
  StickyNote,
  UserCheck,
  Wrench,
  X,
  XCircle,
} from "lucide-react";
import { AppShell } from "./AppShell";
import {
  PaymentStatusBadge,
  ReservationStatusBadge,
  RoomStatusBadge,
  RoomTypeLabel,
} from "./StatusBadge";
import {
  BoutiqueSuiteIllustration,
  OccupancyDonutChart,
  RoomTypeThumbnail,
  TablePagination,
} from "./RoomVisuals";
import { formatDateId, formatRupiah } from "@/lib/format";
import type {
  ReservationRecord,
  ReservationStatus,
  RoomRecord,
  RoomType,
  SessionUser,
} from "@/lib/types";

const ROOM_TYPES: RoomType[] = ["Standard", "Superior", "Deluxe", "Suite"];
const PAGE_SIZE = 10;
const DRAFT_STORAGE_KEY = "hotel_uprak_res_draft";

function isUnpaidGuestOrder(r: ReservationRecord): boolean {
  return (
    r.status === "reserved" &&
    r.handled_by == null &&
    r.payment_status !== "paid"
  );
}

function isReadyForCheckIn(r: ReservationRecord): boolean {
  return (
    r.status === "reserved" &&
    (r.payment_status === "paid" || r.handled_by != null)
  );
}

function offsetDateIso(baseIso: string, offsetDays: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function formatActivityTime(ts?: string): string {
  if (!ts) return "-";
  const normalized = ts.includes("T") ? ts : ts.replace(" ", "T");
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return ts;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function PetugasOperationsView({ user }: { user: SessionUser }) {
  const [rooms, setRooms] = useState<RoomRecord[]>([]);
  const [reservations, setReservations] = useState<ReservationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"rack" | "ledger">("rack");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [markingRoomId, setMarkingRoomId] = useState<number | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    id: number;
    nextStatus: ReservationStatus;
  } | null>(null);
  const [selectedFolio, setSelectedFolio] = useState<ReservationRecord | null>(
    null
  );
  const [copiedPayLink, setCopiedPayLink] = useState(false);

  const [form, setForm] = useState({
    room_id: "",
    guest_name: "",
    guest_phone: "",
    guest_id_number: "",
    check_in_date: todayIso(0),
    check_out_date: todayIso(1),
    notes: "",
    immediate_check_in: true,
  });
  const [draftHydrated, setDraftHydrated] = useState(false);

  // Restore unsaved guest draft from sessionStorage so typed Name/NIK/Phone never vanish
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          setForm((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setDraftHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!draftHydrated) return;
    try {
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(form));
    } catch {
      // ignore storage errors
    }
  }, [form, draftHydrated]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [roomsRes, resRes] = await Promise.all([
        fetch("/api/rooms"),
        fetch("/api/reservations"),
      ]);
      const roomsData = await roomsRes.json();
      const resData = await resRes.json();
      if (!roomsRes.ok) throw new Error(roomsData.error || "Gagal memuat kamar.");
      if (!resRes.ok)
        throw new Error(resData.error || "Gagal memuat reservasi.");

      setRooms(roomsData.rooms || []);
      setReservations(resData.reservations || []);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data operasional."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  useEffect(() => {
    if (!selectedFolio) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSelectedFolio(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedFolio]);

  const availableRooms = useMemo(
    () => rooms.filter((r) => r.status === "available"),
    [rooms]
  );

  const roomStats = useMemo(() => {
    const total = rooms.length;
    const available = rooms.filter((r) => r.status === "available").length;
    const occupied = rooms.filter((r) => r.status === "occupied").length;
    const care = rooms.filter(
      (r) => r.status === "cleaning" || r.status === "maintenance"
    ).length;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return {
      total,
      available,
      occupied,
      care,
      availablePct: pct(available),
      occupiedPct: pct(occupied),
      carePct: pct(care),
    };
  }, [rooms]);

  // Only show PAID (or walk-in staff-created) reservations on the Room Rack as "Dipesan"
  const pendingReservationByRoom = useMemo(() => {
    const map = new Map<number, ReservationRecord>();
    for (const r of reservations) {
      if (isReadyForCheckIn(r) && !map.has(r.room_id)) {
        map.set(r.room_id, r);
      }
    }
    return map;
  }, [reservations]);

  const categoryAvailability = useMemo(() => {
    return ROOM_TYPES.map((type) => {
      const subset = rooms.filter((r) => r.room_type === type);
      const freeUnreserved = subset.filter(
        (r) => r.status === "available" && !pendingReservationByRoom.has(r.id)
      );
      const firstAvail = freeUnreserved[0] ?? subset.find((r) => r.status === "available");
      return {
        type,
        total: subset.length,
        available: freeUnreserved.length,
        firstAvailableId: firstAvail?.id ?? null,
      };
    });
  }, [rooms, pendingReservationByRoom]);

  const activeStayByRoom = useMemo(() => {
    const map = new Map<number, ReservationRecord>();
    for (const r of reservations) {
      if (r.status === "checked_in") {
        map.set(r.room_id, r);
      }
    }
    return map;
  }, [reservations]);

  const roomsByFloor = useMemo(() => {
    const groups = new Map<number, RoomRecord[]>();
    for (const room of rooms) {
      const list = groups.get(room.floor) || [];
      list.push(room);
      groups.set(room.floor, list);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [rooms]);

  const selectedRoom = rooms.find((r) => String(r.id) === form.room_id);
  const computedNights = (() => {
    const start = new Date(`${form.check_in_date}T00:00:00`);
    const end = new Date(`${form.check_out_date}T00:00:00`);
    const diff = Math.round(
      (end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)
    );
    if (Number.isNaN(diff) || diff < 0) return 0;
    return diff === 0 ? 1 : diff;
  })();
  const estimatedTotal = selectedRoom
    ? selectedRoom.price_per_night * computedNights
    : 0;

  function openReservationForRoom(roomId?: number) {
    setForm((prev) => ({
      ...prev,
      room_id: roomId ? String(roomId) : prev.room_id,
    }));
    setShowForm(true);
    setError(null);
    setNotice(null);
  }

  function handleCheckInDateChange(nextIn: string) {
    setForm((prev) => {
      const nextOut = prev.check_out_date < nextIn ? nextIn : prev.check_out_date;
      return { ...prev, check_in_date: nextIn, check_out_date: nextOut };
    });
  }

  async function handleCreateReservation(e: React.FormEvent) {
    e.preventDefault();
    if (computedNights <= 0) {
      setError("Tanggal check-out tidak boleh sebelum tanggal check-in.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          room_id: Number(form.room_id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan reservasi.");

      setShowForm(false);
      const freshForm = {
        room_id: "",
        guest_name: "",
        guest_phone: "",
        guest_id_number: "",
        check_in_date: todayIso(0),
        check_out_date: todayIso(1),
        notes: "",
        immediate_check_in: true,
      };
      setForm(freshForm);
      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      setNotice(
        form.immediate_check_in
          ? `Reservasi ${data.booking_code} berhasil dicatat dan langsung Check-In.`
          : `Reservasi ${data.booking_code} disimpan (Dipesan). Anda bisa langsung klik Check-In pada kartu kamar di Denah Kamar tanpa mengetik ulang data tamu.`
      );
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan reservasi."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusTransition(
    reservation: ReservationRecord,
    nextStatus: ReservationStatus
  ) {
    setBusyId(reservation.id);
    setError(null);
    setNotice(null);

    try {
      const res = await fetch(`/api/reservations/${reservation.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui status.");

      const msg =
        nextStatus === "checked_in"
          ? `Booking ${reservation.booking_code} berhasil Check-In.`
          : nextStatus === "checked_out"
          ? `Booking ${reservation.booking_code} selesai Check-Out. Kamar ${reservation.room_number} masuk antrean pembersihan.`
          : `Booking ${reservation.booking_code} telah dibatalkan.`;

      setConfirmAction(null);
      if (selectedFolio?.id === reservation.id) {
        setSelectedFolio({ ...reservation, status: nextStatus });
      }
      setNotice(msg);
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui status."
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkRoomReady(room: RoomRecord) {
    setMarkingRoomId(room.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/rooms/${room.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "available" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengubah status kamar.");
      setNotice(`Kamar ${room.room_number} kini berstatus Tersedia.`);
      await loadData();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal mengubah status kamar."
      );
    } finally {
      setMarkingRoomId(null);
    }
  }

  const statusCounts = useMemo(
    () => ({
      all: reservations.length,
      unpaid_guest: reservations.filter(isUnpaidGuestOrder).length,
      reserved: reservations.filter(isReadyForCheckIn).length,
      checked_in: reservations.filter((r) => r.status === "checked_in").length,
      checked_out: reservations.filter((r) => r.status === "checked_out").length,
      cancelled: reservations.filter((r) => r.status === "cancelled").length,
    }),
    [reservations]
  );

  const filteredReservations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reservations.filter((r) => {
      const matchStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "unpaid_guest"
          ? isUnpaidGuestOrder(r)
          : statusFilter === "reserved"
          ? isReadyForCheckIn(r)
          : r.status === statusFilter;
      const matchQuery =
        !q ||
        r.guest_name.toLowerCase().includes(q) ||
        r.booking_code.toLowerCase().includes(q) ||
        r.room_number.toLowerCase().includes(q) ||
        r.guest_phone.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [reservations, statusFilter, search]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredReservations.length / PAGE_SIZE)
  );
  const paginatedReservations = filteredReservations.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const recentReservations = useMemo(
    () => reservations.slice(0, 6),
    [reservations]
  );

  return (
    <AppShell
      user={user}
      title="Front Desk & Reservasi"
      subtitle="Pantau denah kamar per lantai, proses check-in/check-out tamu, dan kelola folio menginap."
      actions={
        <button
          type="button"
          onClick={() => openReservationForRoom()}
          className="btn-primary"
        >
          <Plus aria-hidden="true" className="w-4 h-4" />
          <span>Reservasi Baru</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* TOP UNIFIED OVERVIEW PANEL */}
        <section
          aria-label="Ringkasan okupansi dan ketersediaan kamar"
          className="no-print panel-surface grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]"
        >
          <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-6">
            <OccupancyDonutChart
              available={roomStats.available}
              occupied={roomStats.occupied}
              care={roomStats.care}
              total={roomStats.total}
            />

            <div className="flex-1 w-full space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
                  <BedDouble
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>Status Operasional</span>
                </div>
                <span className="font-mono-code text-xs font-semibold text-[var(--slate)]">
                  {roomStats.total} unit
                </span>
              </div>

              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <DoorOpen
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#278c88]"
                    />
                    <span>Tersedia</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#175e5b]">
                    {roomStats.available}{" "}
                    <span className="font-normal text-[var(--ink-secondary)]">
                      ({roomStats.availablePct}%)
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <UserCheck
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#2b6cb0]"
                    />
                    <span>Sedang Menginap</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#234866]">
                    {statusCounts.checked_in}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <Clock
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#d69e2e]"
                    />
                    <span>Menunggu Check-In</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#8a580c]">
                    {statusCounts.reserved}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <Wrench
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#d69e2e]"
                    />
                    <span>Perawatan</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#8a580c]">
                    {roomStats.care}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="lg:col-span-7 p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
                <Layers
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--teal)]"
                />
                <span>Ketersediaan per Tipe Kamar</span>
              </div>
              <span className="text-[11px] text-[var(--ink-secondary)]">
                Data langsung dari database
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 divide-[var(--border)]">
              {categoryAvailability.map((cat) => (
                <div
                  key={cat.type}
                  className="py-2.5 flex items-center justify-between gap-3 sm:border-b sm:border-[var(--border)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <RoomTypeThumbnail type={cat.type} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <RoomTypeLabel type={cat.type} />
                        <span className="font-mono-code text-xs font-semibold text-[#175e5b]">
                          {cat.available}/{cat.total} siap
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-secondary)]">
                        {cat.total === 0
                          ? "Belum ada unit terdaftar"
                          : cat.available > 0
                          ? "Siap untuk check-in"
                          : "Sedang penuh / perawatan"}
                      </div>
                    </div>
                  </div>
                  {cat.firstAvailableId && (
                    <button
                      type="button"
                      onClick={() =>
                        openReservationForRoom(cat.firstAvailableId!)
                      }
                      className="rounded-[4px] border border-[var(--teal)] bg-[var(--soft-teal-tint)] px-2.5 py-1 text-[11px] font-semibold text-[#175e5b] hover:bg-[var(--teal)] hover:text-white transition-colors shrink-0 cursor-pointer"
                    >
                      Check-In
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="no-print animate-panel-in flex items-start justify-between gap-3 rounded-[6px] bg-[#fdf0f1] border border-[#f5c2c7] px-4 py-3 text-sm text-[#9b2c2c]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                aria-hidden="true"
                className="w-4 h-4 mt-0.5 shrink-0"
              />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Tutup pesan error"
              className="p-0.5 rounded hover:bg-rose-100 cursor-pointer"
            >
              <X aria-hidden="true" className="w-4 h-4" />
            </button>
          </div>
        )}

        {notice && (
          <div
            role="status"
            aria-live="polite"
            className="no-print animate-panel-in flex items-start justify-between gap-3 rounded-[6px] bg-[var(--soft-teal-tint)] border border-[var(--soft-teal)] px-4 py-3 text-sm text-[#175e5b]"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                aria-hidden="true"
                className="w-4 h-4 mt-0.5 shrink-0 text-[var(--teal)]"
              />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Tutup notifikasi"
              className="p-0.5 rounded hover:bg-[#d7eeec] cursor-pointer"
            >
              <X aria-hidden="true" className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Inline Reservation Form */}
        {showForm && (
          <form
            onSubmit={handleCreateReservation}
            className="no-print panel-elevated animate-panel-in p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
              <div>
                <h2 className="text-base font-bold text-[var(--slate)]">
                  Formulir Reservasi &amp; Check-In
                </h2>
                <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                  Lengkapi pilihan kamar, jadwal inap, dan identitas tamu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                aria-label="Tutup formulir"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>

            {availableRooms.length === 0 ? (
              <div className="rounded-[6px] bg-[#fef6e7] border border-[#f0d8a8] px-4 py-3 text-sm text-[#8a580c]">
                Belum ada kamar berstatus <strong>Tersedia</strong>. Minta Admin
                menambahkan kamar terlebih dahulu atau selesaikan antrean
                pembersihan di Denah Kamar.
              </div>
            ) : (
              <>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="res-room"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Pilih Kamar
                    </label>
                    <select
                      id="res-room"
                      required
                      value={form.room_id}
                      onChange={(e) =>
                        setForm({ ...form, room_id: e.target.value })
                      }
                      className="field-input"
                    >
                      <option value="">-- Pilih kamar tersedia --</option>
                      {availableRooms.map((r) => (
                        <option key={r.id} value={r.id}>
                          Kamar {r.room_number} · Lt.{r.floor} ({r.room_type},{" "}
                          {r.capacity} org) — {formatRupiah(r.price_per_night)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="res-checkin"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Tanggal Check-In
                    </label>
                    <input
                      id="res-checkin"
                      type="date"
                      required
                      value={form.check_in_date}
                      onChange={(e) => handleCheckInDateChange(e.target.value)}
                      className="field-input tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="res-checkout"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Tanggal Check-Out
                    </label>
                    <input
                      id="res-checkout"
                      type="date"
                      required
                      min={form.check_in_date}
                      value={form.check_out_date}
                      onChange={(e) =>
                        setForm({ ...form, check_out_date: e.target.value })
                      }
                      className="field-input tabular-nums"
                    />
                    {computedNights <= 0 && (
                      <p className="text-xs text-[#9b2c2c]">
                        Check-out tidak boleh sebelum tanggal check-in.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="res-guest"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Nama Tamu
                    </label>
                    <input
                      id="res-guest"
                      type="text"
                      required
                      value={form.guest_name}
                      onChange={(e) =>
                        setForm({ ...form, guest_name: e.target.value })
                      }
                      placeholder="Sesuai KTP / Paspor"
                      className="field-input"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="res-phone"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      No. Telepon
                    </label>
                    <input
                      id="res-phone"
                      type="tel"
                      required
                      value={form.guest_phone}
                      onChange={(e) =>
                        setForm({ ...form, guest_phone: e.target.value })
                      }
                      placeholder="08xxxxxxxxxx"
                      className="field-input font-mono-code"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="res-nik"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      No. Identitas (KTP / SIM)
                    </label>
                    <input
                      id="res-nik"
                      type="text"
                      required
                      value={form.guest_id_number}
                      onChange={(e) =>
                        setForm({ ...form, guest_id_number: e.target.value })
                      }
                      placeholder="16 digit NIK"
                      className="field-input font-mono-code"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 items-start pt-2 border-t border-[var(--border)]">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="res-notes"
                      className="block text-xs font-semibold text-[var(--slate)]"
                    >
                      Catatan / Permintaan Khusus (opsional)
                    </label>
                    <input
                      id="res-notes"
                      type="text"
                      value={form.notes}
                      onChange={(e) =>
                        setForm({ ...form, notes: e.target.value })
                      }
                      placeholder="Misal: bantal tambahan, lantai atas"
                      className="field-input"
                    />
                  </div>

                  <div className="space-y-2 rounded-[6px] bg-[var(--soft-teal-tint)]/70 border border-[var(--soft-teal)] px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor="res-immediate"
                        className="inline-flex items-center gap-2 text-sm font-medium text-[var(--slate)] cursor-pointer"
                      >
                        <input
                          id="res-immediate"
                          type="checkbox"
                          checked={form.immediate_check_in}
                          onChange={(e) =>
                            setForm({
                              ...form,
                              immediate_check_in: e.target.checked,
                            })
                          }
                          className="accent-[var(--teal)]"
                        />
                        <span>Langsung Check-In</span>
                      </label>
                      <div className="text-sm tabular-nums">
                        <span className="text-[var(--ink-secondary)]">
                          {computedNights} mlm ·{" "}
                        </span>
                        <span className="font-bold text-[var(--slate)]">
                          {formatRupiah(estimatedTotal)}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      {form.immediate_check_in
                        ? "Tamu langsung masuk hari ini dan kamar berstatus Terisi."
                        : "Disimpan sebagai reservasi (Dipesan) hingga tamu tiba."}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="btn-secondary"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving || computedNights <= 0}
                    className="btn-primary"
                  >
                    {saving ? "Menyimpan..." : "Simpan Transaksi"}
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* LOWER ASYMMETRIC WORKSPACE */}
        <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 xl:col-span-9 panel-surface overflow-hidden min-w-0">
            <div className="px-5 pt-4 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-6" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "rack"}
                  onClick={() => setActiveTab("rack")}
                  className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeTab === "rack"
                      ? "border-[var(--teal)] text-[var(--slate)]"
                      : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--slate)]"
                  }`}
                >
                  Denah Kamar ({rooms.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "ledger"}
                  onClick={() => setActiveTab("ledger")}
                  className={`pb-3 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                    activeTab === "ledger"
                      ? "border-[var(--teal)] text-[var(--slate)]"
                      : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--slate)]"
                  }`}
                >
                  Buku Reservasi ({reservations.length})
                </button>
              </div>
            </div>

            {/* TAB 1: ROOM RACK */}
            {activeTab === "rack" && (
              <div className="p-5 sm:p-6 space-y-7">
                {loading ? (
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-28 rounded-[6px] bg-[#e8eeee] animate-pulse"
                      />
                    ))}
                  </div>
                ) : rooms.length === 0 ? (
                  <div className="py-6 flex flex-col md:flex-row items-center md:items-start gap-8">
                    <BoutiqueSuiteIllustration />
                    <div className="flex-1 text-center md:text-left space-y-2">
                      <h2 className="text-lg font-bold text-[var(--slate)]">
                        Belum Ada Kamar untuk Ditampilkan
                      </h2>
                      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-md">
                        Denah per lantai akan tampil otomatis setelah Admin
                        mendaftarkan unit kamar pada halaman Master Data Kamar.
                      </p>
                    </div>
                  </div>
                ) : (
                  roomsByFloor.map(([floor, floorRooms]) => (
                    <section key={floor} className="space-y-3">
                      <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-2">
                        <h2 className="text-xs font-bold uppercase tracking-[0.07em] text-[var(--slate)]">
                          Lantai {floor}
                        </h2>
                        <span className="text-xs text-[var(--ink-secondary)] tabular-nums">
                          {
                            floorRooms.filter((r) => r.status === "available")
                              .length
                          }{" "}
                          dari {floorRooms.length} tersedia
                        </span>
                      </div>

                      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                        {floorRooms.map((room) => {
                          const stay = activeStayByRoom.get(room.id);
                          const pendingRes =
                            room.status === "available"
                              ? pendingReservationByRoom.get(room.id)
                              : undefined;
                          const tileBg = pendingRes
                            ? "bg-[#fffcf2] border-[#f0d8a8] hover:border-[#d69e2e]"
                            : room.status === "available"
                            ? "bg-white border-[var(--border)] hover:border-[var(--teal)]"
                            : room.status === "occupied"
                            ? "bg-[#f3f8fc] border-[#c4d8e8] hover:border-[#2b6cb0]"
                            : room.status === "cleaning"
                            ? "bg-[#fffcf2] border-[#f0d8a8]"
                            : "bg-[#fdf5f5] border-[#f5c2c7]";

                          return (
                            <div
                              key={room.id}
                              className={`rounded-[6px] border p-3.5 flex flex-col justify-between gap-3 transition-colors ${tileBg}`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <RoomTypeThumbnail
                                    type={room.room_type}
                                    size="sm"
                                  />
                                  <div>
                                    <div className="font-mono-code text-base font-bold text-[var(--slate)] leading-none">
                                      {room.room_number}
                                    </div>
                                    <div className="mt-1 flex items-center gap-1.5">
                                      <RoomTypeLabel type={room.room_type} />
                                      <span className="text-[11px] text-[var(--ink-secondary)] tabular-nums">
                                        · {room.capacity} org
                                      </span>
                                    </div>
                                  </div>
                                </div>
                                {pendingRes ? (
                                  <div className="flex flex-col items-end gap-1">
                                    <ReservationStatusBadge status="reserved" />
                                    {pendingRes.payment_status === "paid" && (
                                      <PaymentStatusBadge status="paid" />
                                    )}
                                  </div>
                                ) : (
                                  <RoomStatusBadge status={room.status} />
                                )}
                              </div>

                              <div className="pt-2 border-t border-[var(--border)]/80 flex items-center justify-between gap-2">
                                {room.status === "available" && pendingRes && (
                                  <>
                                    <div className="min-w-0">
                                      <div className="text-xs font-semibold text-[#8a580c] truncate">
                                        {pendingRes.guest_name}
                                      </div>
                                      <div className="font-mono-code text-[10px] text-[var(--ink-secondary)] truncate">
                                        {pendingRes.guest_phone}
                                      </div>
                                    </div>
                                    <div className="inline-flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setSelectedFolio(pendingRes)
                                        }
                                        className="rounded-[4px] border border-[var(--border-strong)] bg-white px-2 py-1 text-[11px] font-medium text-[var(--slate)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                                      >
                                        Folio
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyId === pendingRes.id}
                                        onClick={() =>
                                          handleStatusTransition(
                                            pendingRes,
                                            "checked_in"
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--teal)] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[var(--teal-hover)] disabled:opacity-50 cursor-pointer"
                                      >
                                        <LogIn
                                          aria-hidden="true"
                                          className="w-3 h-3"
                                        />
                                        <span>
                                          {busyId === pendingRes.id
                                            ? "..."
                                            : "Check-In"}
                                        </span>
                                      </button>
                                    </div>
                                  </>
                                )}

                                {room.status === "available" && !pendingRes && (
                                  <>
                                    <span className="font-mono-code text-xs font-medium text-[var(--ink-secondary)]">
                                      {formatRupiah(room.price_per_night)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openReservationForRoom(room.id)
                                      }
                                      className="text-xs font-semibold text-[var(--teal)] hover:underline cursor-pointer"
                                    >
                                      Check-In →
                                    </button>
                                  </>
                                )}

                                {room.status === "occupied" && (
                                  <>
                                    <span className="text-xs font-medium text-[#234866] truncate">
                                      {stay ? stay.guest_name : "Tamu Aktif"}
                                    </span>
                                    {stay &&
                                      (confirmAction?.id === stay.id &&
                                      confirmAction.nextStatus ===
                                        "checked_out" ? (
                                        <div className="inline-flex items-center gap-1 shrink-0">
                                          <button
                                            type="button"
                                            disabled={busyId === stay.id}
                                            onClick={() =>
                                              handleStatusTransition(
                                                stay,
                                                "checked_out"
                                              )
                                            }
                                            className="rounded-[4px] bg-[var(--teal)] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[var(--teal-hover)] disabled:opacity-50 cursor-pointer"
                                          >
                                            {busyId === stay.id
                                              ? "..."
                                              : "Yakin"}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setConfirmAction(null)
                                            }
                                            className="rounded-[4px] border border-[var(--border-strong)] bg-white px-2 py-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                                          >
                                            Batal
                                          </button>
                                        </div>
                                      ) : (
                                        <div className="inline-flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setSelectedFolio(stay)
                                            }
                                            className="rounded-[4px] border border-[var(--border-strong)] bg-white px-2 py-1 text-[11px] font-medium text-[#234866] hover:bg-[var(--bg-canvas)] cursor-pointer"
                                          >
                                            Folio
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setConfirmAction({
                                                id: stay.id,
                                                nextStatus: "checked_out",
                                              })
                                            }
                                            className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--teal)] bg-[var(--soft-teal-tint)] px-2 py-1 text-[11px] font-semibold text-[#175e5b] hover:bg-[var(--teal)] hover:text-white transition-colors cursor-pointer"
                                          >
                                            <LogOut
                                              aria-hidden="true"
                                              className="w-3 h-3"
                                            />
                                            <span>Check-Out</span>
                                          </button>
                                        </div>
                                      ))}
                                  </>
                                )}

                                {room.status === "cleaning" && (
                                  <>
                                    <span className="text-xs text-[#8a580c]">
                                      Housekeeping
                                    </span>
                                    <button
                                      type="button"
                                      disabled={markingRoomId === room.id}
                                      onClick={() => handleMarkRoomReady(room)}
                                      className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--teal)] px-2.5 py-1 text-xs font-medium text-white hover:bg-[var(--teal-hover)] disabled:opacity-50 cursor-pointer"
                                    >
                                      <Sparkles
                                        aria-hidden="true"
                                        className="w-3 h-3"
                                      />
                                      <span>
                                        {markingRoomId === room.id
                                          ? "..."
                                          : "Tandai Siap"}
                                      </span>
                                    </button>
                                  </>
                                )}

                                {room.status === "maintenance" && (
                                  <span className="text-xs text-[#9b2c2c] truncate">
                                    {room.description || "Dalam perbaikan"}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))
                )}
              </div>
            )}

            {/* TAB 2: RESERVATION LEDGER */}
            {activeTab === "ledger" && (
              <div>
                <div className="p-4 border-b border-[var(--border)] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
                  <div className="relative flex-1 max-w-sm">
                    <Search
                      aria-hidden="true"
                      className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                    <input
                      type="search"
                      aria-label="Cari tamu, kode booking, atau nomor kamar"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Cari nama tamu, kode, atau no. kamar..."
                      className="field-input pl-9 py-1.5"
                    />
                  </div>

                  <div className="flex items-center gap-3 overflow-x-auto">
                    {[
                      { key: "all", label: "Semua", count: statusCounts.all },
                      {
                        key: "unpaid_guest",
                        label: "Belum Bayar",
                        count: statusCounts.unpaid_guest,
                      },
                      {
                        key: "reserved",
                        label: "Siap Check-In",
                        count: statusCounts.reserved,
                      },
                      {
                        key: "checked_in",
                        label: "Check-In",
                        count: statusCounts.checked_in,
                      },
                      {
                        key: "checked_out",
                        label: "Check-Out",
                        count: statusCounts.checked_out,
                      },
                      {
                        key: "cancelled",
                        label: "Batal",
                        count: statusCounts.cancelled,
                      },
                    ].map((tab) => {
                      const active = statusFilter === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setStatusFilter(tab.key)}
                          className={`pb-1 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                            active
                              ? "border-[var(--teal)] text-[var(--slate)]"
                              : "border-transparent text-[var(--ink-secondary)] hover:text-[var(--slate)]"
                          }`}
                        >
                          <span>{tab.label}</span>
                          <span
                            className={`ml-1 font-mono-code text-[11px] ${
                              active
                                ? "text-[var(--teal)]"
                                : "text-[var(--ink-secondary)]"
                            }`}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {reservations.length === 0 ? (
                  <div className="px-6 sm:px-10 py-12 flex flex-col md:flex-row items-center md:items-start gap-8">
                    <BoutiqueSuiteIllustration />
                    <div className="flex-1 text-center md:text-left space-y-4">
                      <div className="space-y-1.5">
                        <h2 className="text-lg font-bold text-[var(--slate)]">
                          Belum Ada Reservasi Tercatat
                        </h2>
                        <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-md">
                          Mulai catat kedatangan atau reservasi tamu untuk
                          melacak hunian kamar dan menerbitkan folio tamu.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openReservationForRoom()}
                        className="btn-primary"
                      >
                        <Plus aria-hidden="true" className="w-4 h-4" />
                        <span>Buat Reservasi Pertama</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                            <th scope="col" className="py-3 px-4">
                              Kode
                            </th>
                            <th scope="col" className="py-3 px-4">
                              Tamu
                            </th>
                            <th scope="col" className="py-3 px-4">
                              Kamar
                            </th>
                            <th scope="col" className="py-3 px-4">
                              Jadwal
                            </th>
                            <th scope="col" className="py-3 px-4 text-right">
                              Total
                            </th>
                            <th scope="col" className="py-3 px-4">
                              Status
                            </th>
                            <th scope="col" className="py-3 px-4 text-right">
                              Aksi
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border)]">
                          {paginatedReservations.length === 0 ? (
                            <tr>
                              <td
                                colSpan={7}
                                className="py-10 px-4 text-center text-sm text-[var(--ink-secondary)]"
                              >
                                Tidak ada transaksi yang cocok dengan filter.
                              </td>
                            </tr>
                          ) : (
                            paginatedReservations.map((r) => {
                              const isConfirming = confirmAction?.id === r.id;
                              return (
                                <tr
                                  key={r.id}
                                  className="hover:bg-[var(--surface-muted)] transition-colors"
                                >
                                  <td className="py-3.5 px-4 font-mono-code text-xs font-medium whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedFolio(r)}
                                      className="text-[var(--teal)] hover:underline cursor-pointer"
                                    >
                                      {r.booking_code}
                                    </button>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <div className="flex items-center gap-1.5 font-medium text-[var(--slate)]">
                                      <span>{r.guest_name}</span>
                                      {r.notes && (
                                        <span
                                          title={`Catatan: ${r.notes}`}
                                          className="text-[var(--teal)]"
                                        >
                                          <StickyNote
                                            aria-hidden="true"
                                            className="w-3.5 h-3.5"
                                          />
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs text-[var(--ink-secondary)] font-mono-code">
                                      {r.guest_phone}
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 whitespace-nowrap">
                                    <div className="flex items-center gap-2.5">
                                      <RoomTypeThumbnail
                                        type={r.room_type}
                                        size="sm"
                                      />
                                      <div>
                                        <div className="font-mono-code text-xs font-semibold text-[var(--slate)]">
                                          {r.room_number}
                                        </div>
                                        <RoomTypeLabel type={r.room_type} />
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 text-xs tabular-nums whitespace-nowrap">
                                    <div>
                                      {formatDateId(r.check_in_date)} –{" "}
                                      {formatDateId(r.check_out_date)}
                                    </div>
                                    <div className="text-[var(--ink-secondary)]">
                                      {r.nights} malam
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 text-right font-mono-code text-xs font-semibold whitespace-nowrap">
                                    {formatRupiah(r.total_price)}
                                  </td>
                                  <td className="py-3.5 px-4 whitespace-nowrap">
                                    <div className="flex flex-col items-start gap-1">
                                      {!isUnpaidGuestOrder(r) && (
                                        <ReservationStatusBadge
                                          status={r.status}
                                        />
                                      )}
                                      <PaymentStatusBadge
                                        status={r.payment_status || "unpaid"}
                                      />
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                    {isConfirming ? (
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={busyId === r.id}
                                          onClick={() =>
                                            handleStatusTransition(
                                              r,
                                              confirmAction.nextStatus
                                            )
                                          }
                                          className={`rounded-[4px] px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                                            confirmAction.nextStatus ===
                                            "cancelled"
                                              ? "bg-[#c53030] hover:bg-[#9b2c2c]"
                                              : "bg-[var(--teal)] hover:bg-[var(--teal-hover)]"
                                          }`}
                                        >
                                          {busyId === r.id
                                            ? "..."
                                            : confirmAction.nextStatus ===
                                              "cancelled"
                                            ? "Yakin Batal"
                                            : "Yakin Check-Out"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmAction(null)}
                                          className="rounded-[4px] border border-[var(--border-strong)] bg-white px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                                        >
                                          Tidak
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          onClick={() => setSelectedFolio(r)}
                                          className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                                        >
                                          <FileText
                                            aria-hidden="true"
                                            className="w-3 h-3 text-[var(--ink-secondary)]"
                                          />
                                          <span>Folio</span>
                                        </button>
                                        {r.status === "reserved" && (
                                          <>
                                            {isReadyForCheckIn(r) ? (
                                              <button
                                                type="button"
                                                disabled={busyId === r.id}
                                                onClick={() =>
                                                  handleStatusTransition(
                                                    r,
                                                    "checked_in"
                                                  )
                                                }
                                                className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--teal)] px-2.5 py-1 text-xs font-medium text-white hover:bg-[var(--teal-hover)] disabled:opacity-50 cursor-pointer"
                                              >
                                                <LogIn
                                                  aria-hidden="true"
                                                  className="w-3 h-3"
                                                />
                                                <span>Check-In</span>
                                              </button>
                                            ) : (
                                              <span className="inline-flex items-center rounded-[4px] border border-[#e5e2da] bg-[#faf9f6] px-2 py-1 text-[11px] font-medium text-[#718096]">
                                                Menunggu Bayar
                                              </span>
                                            )}
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setConfirmAction({
                                                  id: r.id,
                                                  nextStatus: "cancelled",
                                                })
                                              }
                                              className="inline-flex items-center gap-1 rounded-[4px] border border-[#f5c2c7] bg-white px-2.5 py-1 text-xs font-medium text-[#9b2c2c] hover:bg-[#fdf0f1] cursor-pointer"
                                            >
                                              <XCircle
                                                aria-hidden="true"
                                                className="w-3 h-3"
                                              />
                                              <span>Batal</span>
                                            </button>
                                          </>
                                        )}
                                        {r.status === "checked_in" && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setConfirmAction({
                                                id: r.id,
                                                nextStatus: "checked_out",
                                              })
                                            }
                                            className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--teal)] bg-[var(--soft-teal-tint)] px-2.5 py-1 text-xs font-semibold text-[#175e5b] hover:bg-[#d7eeec] cursor-pointer"
                                          >
                                            <LogOut
                                              aria-hidden="true"
                                              className="w-3 h-3"
                                            />
                                            <span>Check-Out</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    <TablePagination
                      page={page}
                      totalPages={totalPages}
                      totalItems={filteredReservations.length}
                      pageSize={PAGE_SIZE}
                      onPageChange={setPage}
                    />
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right Unboxed Activity Rail */}
          <aside
            aria-label="Aktivitas front desk terbaru"
            className="lg:col-span-4 xl:col-span-3 lg:border-l lg:border-[var(--border)] lg:pl-6 space-y-4"
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
              <Activity
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--teal)]"
              />
              <span>Aktivitas Reservasi</span>
            </div>

            {loading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-12 bg-[#e8eeee] rounded-[4px] animate-pulse"
                  />
                ))}
              </div>
            ) : recentReservations.length === 0 ? (
              <div className="border-t border-[var(--border)] pt-4 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--slate)]">
                  Belum ada aktivitas reservasi.
                </p>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  Transaksi check-in, reservasi, dan check-out terbaru akan
                  tampil otomatis di sini.
                </p>
              </div>
            ) : (
              <ol className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {recentReservations.map((r) => (
                  <li key={r.id} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedFolio(r)}
                        className="text-xs font-semibold text-[var(--slate)] hover:text-[var(--teal)] truncate text-left cursor-pointer"
                      >
                        {r.guest_name}
                      </button>
                      <span className="font-mono-code text-[10px] text-[var(--ink-secondary)] shrink-0">
                        {formatActivityTime(r.created_at)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--ink-secondary)]">
                        Kamar{" "}
                        <span className="font-mono-code font-medium text-[var(--slate)]">
                          {r.room_number}
                        </span>
                      </span>
                      {isUnpaidGuestOrder(r) ? (
                        <PaymentStatusBadge
                          status={r.payment_status || "unpaid"}
                        />
                      ) : (
                        <ReservationStatusBadge status={r.status} />
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      </div>

      {/* Guest Folio Slide-Over Drawer */}
      {selectedFolio && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Folio tamu ${selectedFolio.guest_name}`}
          className="fixed inset-0 z-50 flex justify-end print:static print:block"
        >
          <div
            className="no-print fixed inset-0 bg-[#1e2f33]/45"
            onClick={() => setSelectedFolio(null)}
          />
          <div className="relative z-10 w-full max-w-md bg-white h-full overflow-y-auto border-l border-[var(--border)] p-6 flex flex-col justify-between shadow-2xl print:max-w-none print:border-0 print:shadow-none">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                <div>
                  <div className="font-mono-code text-xs text-[var(--teal)] font-semibold">
                    {selectedFolio.booking_code}
                  </div>
                  <h2 className="text-lg font-bold text-[var(--slate)] mt-0.5">
                    Folio Tamu — Hotel Yeoyu
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFolio(null)}
                  aria-label="Tutup folio"
                  className="no-print p-1.5 rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                >
                  <X aria-hidden="true" className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">
                    Status Menginap
                  </span>
                  {isUnpaidGuestOrder(selectedFolio) ? (
                    <span className="inline-flex items-center rounded-[4px] border border-[#e5e2da] bg-[#faf9f6] px-2 py-0.5 text-xs font-medium text-[#718096]">
                      Belum Aktif (Menunggu Pembayaran)
                    </span>
                  ) : (
                    <ReservationStatusBadge status={selectedFolio.status} />
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">
                    Status Pembayaran
                  </span>
                  <PaymentStatusBadge
                    status={selectedFolio.payment_status || "unpaid"}
                  />
                </div>
              </div>

              {selectedFolio.status !== "cancelled" && (
                <div className="no-print rounded-[6px] border border-[var(--soft-teal)] bg-[var(--soft-teal-tint)]/60 px-3.5 py-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#175e5b]">
                    <CreditCard aria-hidden="true" className="w-3.5 h-3.5" />
                    <span>Link Pembayaran Tamu (QRIS / Transfer Bank)</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const payUrl = `${window.location.origin}/pembayaran/${encodeURIComponent(
                          selectedFolio.booking_code
                        )}`;
                        try {
                          await navigator.clipboard.writeText(payUrl);
                          setCopiedPayLink(true);
                          setTimeout(() => setCopiedPayLink(false), 2000);
                        } catch {
                          // ignore clipboard error
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--slate)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                    >
                      {copiedPayLink ? (
                        <>
                          <Check
                            aria-hidden="true"
                            className="w-3 h-3 text-[var(--teal)]"
                          />
                          <span>Link Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="w-3 h-3" />
                          <span>Salin Link Bayar</span>
                        </>
                      )}
                    </button>
                    <a
                      href={`/pembayaran/${encodeURIComponent(
                        selectedFolio.booking_code
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--teal)] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[var(--teal-hover)]"
                    >
                      <span>Buka Portal</span>
                      <ExternalLink aria-hidden="true" className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}

              <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-sm">
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[var(--ink-secondary)]">Nama Tamu</dt>
                  <dd className="font-semibold text-[var(--slate)] text-right">
                    {selectedFolio.guest_name}
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[var(--ink-secondary)]">
                    No. Identitas (NIK)
                  </dt>
                  <dd className="font-mono-code text-xs font-medium text-right">
                    {selectedFolio.guest_id_number}
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[var(--ink-secondary)]">Telepon</dt>
                  <dd className="font-mono-code text-xs font-medium text-right">
                    {selectedFolio.guest_phone}
                  </dd>
                </div>
                {selectedFolio.guest_email && (
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-[var(--ink-secondary)]">Email</dt>
                    <dd className="text-xs font-medium text-right break-all">
                      {selectedFolio.guest_email}
                    </dd>
                  </div>
                )}
                {selectedFolio.guest_count && (
                  <div className="py-3 flex justify-between gap-4">
                    <dt className="text-[var(--ink-secondary)]">Jumlah Tamu</dt>
                    <dd className="text-xs font-medium text-right tabular-nums">
                      {selectedFolio.guest_count} orang
                    </dd>
                  </div>
                )}
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[var(--ink-secondary)]">Kamar</dt>
                  <dd className="font-semibold text-right">
                    <span className="font-mono-code">
                      {selectedFolio.room_number}
                    </span>{" "}
                    ({selectedFolio.room_type})
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[var(--ink-secondary)]">Check-In</dt>
                  <dd className="tabular-nums text-right">
                    {formatDateId(selectedFolio.check_in_date)}
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[var(--ink-secondary)]">Check-Out</dt>
                  <dd className="tabular-nums text-right">
                    {formatDateId(selectedFolio.check_out_date)} (
                    {selectedFolio.nights} malam)
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[var(--ink-secondary)]">Total Tagihan</dt>
                  <dd className="font-bold tabular-nums text-[var(--slate)] text-right">
                    {formatRupiah(selectedFolio.total_price)}
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[var(--ink-secondary)]">Petugas</dt>
                  <dd className="text-right">
                    {selectedFolio.handled_by_name || "-"}
                  </dd>
                </div>
              </dl>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[var(--slate)]">
                  Catatan / Permintaan Khusus
                </div>
                <p className="text-sm text-[var(--ink-primary)] bg-[var(--surface-muted)] rounded-[6px] px-3.5 py-2.5 border border-[var(--border)]">
                  {selectedFolio.notes || "Tidak ada catatan khusus."}
                </p>
              </div>
            </div>

            <div className="no-print pt-6 mt-6 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="btn-secondary text-xs py-2"
              >
                <Printer aria-hidden="true" className="w-3.5 h-3.5" />
                <span>Cetak Bukti</span>
              </button>

              {isReadyForCheckIn(selectedFolio) && (
                <button
                  type="button"
                  disabled={busyId === selectedFolio.id}
                  onClick={() =>
                    handleStatusTransition(selectedFolio, "checked_in")
                  }
                  className="btn-primary text-xs py-2"
                >
                  <LogIn aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>
                    {busyId === selectedFolio.id
                      ? "Memproses..."
                      : "Proses Check-In"}
                  </span>
                </button>
              )}

              {isUnpaidGuestOrder(selectedFolio) && (
                <span className="text-xs font-medium text-[#8a580c]">
                  Tamu belum bayar · Check-In aktif setelah Lunas
                </span>
              )}

              {selectedFolio.status === "checked_in" && (
                <button
                  type="button"
                  disabled={busyId === selectedFolio.id}
                  onClick={() =>
                    handleStatusTransition(selectedFolio, "checked_out")
                  }
                  className="btn-primary text-xs py-2"
                >
                  <LogOut aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>
                    {busyId === selectedFolio.id
                      ? "Memproses..."
                      : "Check-Out Sekarang"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
