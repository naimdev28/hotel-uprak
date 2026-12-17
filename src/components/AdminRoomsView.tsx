"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowUpDown,
  BedDouble,
  CheckCircle2,
  DoorOpen,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { RoomStatusBadge, RoomTypeLabel } from "./StatusBadge";
import {
  BoutiqueSuiteIllustration,
  OccupancyDonutChart,
  RoomTypeThumbnail,
  TablePagination,
} from "./RoomVisuals";
import { formatRupiah } from "@/lib/format";
import type { RoomRecord, RoomStatus, RoomType, SessionUser } from "@/lib/types";

const ROOM_TYPES: RoomType[] = ["Standard", "Superior", "Deluxe", "Suite"];
const PAGE_SIZE = 10;

const TYPE_PRESETS: Record<RoomType, { price: number; capacity: number }> = {
  Standard: { price: 350000, capacity: 2 },
  Superior: { price: 520000, capacity: 2 },
  Deluxe: { price: 780000, capacity: 3 },
  Suite: { price: 1350000, capacity: 4 },
};

interface RoomFormState {
  room_number: string;
  room_type: RoomType;
  floor: number;
  capacity: number;
  price_per_night: number;
  status: RoomStatus;
  description: string;
}

const EMPTY_FORM: RoomFormState = {
  room_number: "",
  room_type: "Standard",
  floor: 1,
  capacity: 2,
  price_per_night: 350000,
  status: "available",
  description: "",
};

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

export function AdminRoomsView({ user }: { user: SessionUser }) {
  const [rooms, setRooms] = useState<RoomRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"room_number" | "price_per_night">(
    "room_number"
  );
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<RoomFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat kamar.");
      setRooms(data.rooms || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal memuat data kamar.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  function openCreate(presetType?: RoomType) {
    const type = presetType || "Standard";
    const preset = TYPE_PRESETS[type];
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      room_type: type,
      price_per_night: preset.price,
      capacity: preset.capacity,
    });
    setShowForm(true);
    setConfirmDeleteId(null);
    setNotice(null);
    setError(null);
  }

  function openEdit(room: RoomRecord) {
    setEditingId(room.id);
    setForm({
      room_number: room.room_number,
      room_type: room.room_type,
      floor: room.floor,
      capacity: room.capacity,
      price_per_night: room.price_per_night,
      status: room.status,
      description: room.description || "",
    });
    setShowForm(true);
    setConfirmDeleteId(null);
    setNotice(null);
    setError(null);
  }

  function handleRoomNumberChange(value: string) {
    const firstDigit = value.trim().match(/^([1-9])\d{2,}$/)?.[1];
    setForm((prev) => ({
      ...prev,
      room_number: value,
      floor: !editingId && firstDigit ? Number(firstDigit) : prev.floor,
    }));
  }

  function handleRoomTypeChange(nextType: RoomType) {
    const preset = TYPE_PRESETS[nextType];
    setForm((prev) => ({
      ...prev,
      room_type: nextType,
      price_per_night: !editingId ? preset.price : prev.price_per_night,
      capacity: !editingId ? preset.capacity : prev.capacity,
    }));
  }

  async function saveRoom(keepOpenAfterCreate: boolean) {
    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const url = editingId ? `/api/rooms/${editingId}` : "/api/rooms";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan kamar.");

      const savedNo = form.room_number;
      if (keepOpenAfterCreate && !editingId) {
        const nextNum = /^\d+$/.test(savedNo) ? String(Number(savedNo) + 1) : "";
        setForm((prev) => ({ ...prev, room_number: nextNum }));
        setNotice(`Kamar ${savedNo} disimpan. Lanjutkan input kamar berikutnya.`);
      } else {
        setShowForm(false);
        setEditingId(null);
        setNotice(
          editingId
            ? `Kamar ${savedNo} berhasil diperbarui.`
            : `Kamar ${savedNo} berhasil ditambahkan.`
        );
      }
      await loadRooms();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan kamar.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await saveRoom(false);
  }

  async function handleDelete(room: RoomRecord) {
    setDeletingId(room.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/rooms/${room.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus kamar.");
      setConfirmDeleteId(null);
      setNotice(`Kamar ${room.room_number} berhasil dihapus.`);
      await loadRooms();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal menghapus kamar.");
    } finally {
      setDeletingId(null);
    }
  }

  function toggleSort(column: "room_number" | "price_per_night") {
    if (sortBy === column) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDir("asc");
    }
  }

  const stats = useMemo(() => {
    const total = rooms.length;
    const available = rooms.filter((r) => r.status === "available").length;
    const occupied = rooms.filter((r) => r.status === "occupied").length;
    const cleaning = rooms.filter((r) => r.status === "cleaning").length;
    const maintenance = rooms.filter((r) => r.status === "maintenance").length;
    const care = cleaning + maintenance;
    const floors = new Set(rooms.map((r) => r.floor)).size;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

    return {
      total,
      available,
      occupied,
      cleaning,
      maintenance,
      care,
      floors,
      availablePct: pct(available),
      occupiedPct: pct(occupied),
      carePct: pct(care),
    };
  }, [rooms]);

  const categorySummary = useMemo(() => {
    return ROOM_TYPES.map((type) => {
      const subset = rooms.filter((r) => r.room_type === type);
      const avail = subset.filter((r) => r.status === "available").length;
      const minPrice =
        subset.length > 0
          ? Math.min(...subset.map((r) => r.price_per_night))
          : null;
      return {
        type,
        total: subset.length,
        available: avail,
        minPrice,
      };
    });
  }, [rooms]);

  const recentActivities = useMemo(() => {
    return [...rooms]
      .sort((a, b) => {
        const tA = new Date(
          (a.updated_at || a.created_at).replace(" ", "T")
        ).getTime();
        const tB = new Date(
          (b.updated_at || b.created_at).replace(" ", "T")
        ).getTime();
        return tB - tA;
      })
      .slice(0, 6)
      .map((room) => {
        const isUpdated =
          Boolean(room.updated_at) && room.updated_at !== room.created_at;
        return {
          id: room.id,
          room_number: room.room_number,
          room_type: room.room_type,
          status: room.status,
          action: isUpdated ? "Status / data diperbarui" : "Kamar ditambahkan",
          timestamp: room.updated_at || room.created_at,
        };
      });
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms
      .filter((room) => {
        const matchStatus =
          statusFilter === "all" || room.status === statusFilter;
        const matchQuery =
          !q ||
          room.room_number.toLowerCase().includes(q) ||
          room.room_type.toLowerCase().includes(q) ||
          (room.description || "").toLowerCase().includes(q);
        return matchStatus && matchQuery;
      })
      .sort((a, b) => {
        const cmp =
          sortBy === "price_per_night"
            ? a.price_per_night - b.price_per_night
            : a.room_number.localeCompare(b.room_number, undefined, {
                numeric: true,
              });
        return sortDir === "asc" ? cmp : -cmp;
      });
  }, [rooms, statusFilter, search, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredRooms.length / PAGE_SIZE));
  const paginatedRooms = filteredRooms.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const statusOptions: RoomStatus[] = editingId
    ? ["available", "occupied", "cleaning", "maintenance"]
    : ["available", "cleaning", "maintenance"];

  return (
    <AppShell
      user={user}
      title="Master Data Kamar"
      subtitle="Kelola inventaris kamar, tarif per malam, klasifikasi tipe, dan status operasional."
      actions={
        <button
          type="button"
          onClick={() => openCreate()}
          className="btn-primary"
        >
          <Plus aria-hidden="true" className="w-4 h-4" />
          <span>Tambah Kamar</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* TOP UNIFIED OVERVIEW PANEL (Single structured horizontal split, not 4 separate boxes) */}
        <section
          aria-label="Ringkasan okupansi dan kategori kamar"
          className="panel-surface grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]"
        >
          {/* Left: Occupancy Donut Chart + Status Metrics */}
          <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-6">
            <OccupancyDonutChart
              available={stats.available}
              occupied={stats.occupied}
              care={stats.care}
              total={stats.total}
            />

            <div className="flex-1 w-full space-y-3">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
                  <BedDouble
                    aria-hidden="true"
                    className="w-3.5 h-3.5 text-[var(--teal)]"
                  />
                  <span>Inventaris Kamar</span>
                </div>
                <span className="font-mono-code text-xs font-semibold text-[var(--slate)]">
                  {stats.total} unit
                  {stats.floors > 0 ? ` · ${stats.floors} lt` : ""}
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
                    {stats.available}{" "}
                    <span className="font-normal text-[var(--ink-secondary)]">
                      ({stats.availablePct}%)
                    </span>
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <UserCheck
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#2b6cb0]"
                    />
                    <span>Terisi</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#234866]">
                    {stats.occupied}{" "}
                    <span className="font-normal text-[var(--ink-secondary)]">
                      ({stats.occupiedPct}%)
                    </span>
                  </dd>
                </div>

                <div className="flex items-center justify-between">
                  <dt className="inline-flex items-center gap-2 text-[var(--ink-secondary)]">
                    <Wrench
                      aria-hidden="true"
                      className="w-3.5 h-3.5 text-[#d69e2e]"
                    />
                    <span>Dalam Perawatan</span>
                  </dt>
                  <dd className="font-mono-code font-semibold text-[#8a580c]">
                    {stats.care}{" "}
                    <span className="font-normal text-[var(--ink-secondary)]">
                      ({stats.carePct}%)
                    </span>
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Right: Room Category Summary from DB */}
          <div className="lg:col-span-7 p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
                <Layers
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--teal)]"
                />
                <span>Kategori Kamar</span>
              </div>
              <span className="text-[11px] text-[var(--ink-secondary)]">
                Klik + untuk tambah cepat per tipe
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 divide-y sm:divide-y-0 divide-[var(--border)]">
              {categorySummary.map((cat) => (
                <div
                  key={cat.type}
                  className="py-2.5 flex items-center justify-between gap-3 sm:border-b sm:border-[var(--border)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <RoomTypeThumbnail type={cat.type} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <RoomTypeLabel type={cat.type} />
                        <span className="font-mono-code text-xs font-semibold text-[var(--ink-primary)]">
                          {cat.total} unit
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--ink-secondary)] truncate tabular-nums">
                        {cat.total > 0
                          ? `${cat.available} tersedia · mulai ${formatRupiah(
                              cat.minPrice || 0
                            )}`
                          : "Belum ada unit terdaftar"}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreate(cat.type)}
                    title={`Tambah kamar ${cat.type}`}
                    aria-label={`Tambah kamar tipe ${cat.type}`}
                    className="p-1.5 rounded-[4px] border border-[var(--border-strong)] bg-white text-[var(--teal)] hover:bg-[var(--teal)] hover:border-[var(--teal)] hover:text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus aria-hidden="true" className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Alerts */}
        {error && (
          <div
            role="alert"
            className="animate-panel-in flex items-start justify-between gap-3 rounded-[6px] border border-[#f5c2c7] bg-[#fdf0f1] px-4 py-3 text-sm text-[#9b2c2c]"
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
            className="animate-panel-in flex items-start justify-between gap-3 rounded-[6px] border border-[var(--soft-teal)] bg-[var(--soft-teal-tint)] px-4 py-3 text-sm text-[#175e5b]"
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

        {/* Inline Create/Edit Form */}
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="panel-elevated animate-panel-in p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
              <div className="flex items-center gap-3">
                <RoomTypeThumbnail type={form.room_type} size="md" />
                <div>
                  <h2 className="text-base font-bold text-[var(--slate)]">
                    {editingId ? "Perbarui Data Kamar" : "Tambah Kamar Baru"}
                  </h2>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    Lantai dan tarif awal otomatis menyesuaikan nomor serta tipe
                    kamar.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-[5px] text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                aria-label="Tutup form"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="room-number"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Nomor Kamar
                </label>
                <input
                  id="room-number"
                  type="text"
                  required
                  value={form.room_number}
                  onChange={(e) => handleRoomNumberChange(e.target.value)}
                  placeholder="Misal: 101, 204"
                  className="field-input font-mono-code"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="room-type"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Tipe Kamar
                </label>
                <select
                  id="room-type"
                  value={form.room_type}
                  onChange={(e) =>
                    handleRoomTypeChange(e.target.value as RoomType)
                  }
                  className="field-input"
                >
                  {ROOM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="room-price"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Tarif per Malam (Rp)
                </label>
                <input
                  id="room-price"
                  type="number"
                  min={50000}
                  step={10000}
                  required
                  value={form.price_per_night}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      price_per_night: Number(e.target.value),
                    })
                  }
                  className="field-input tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="room-floor"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Lantai
                </label>
                <input
                  id="room-floor"
                  type="number"
                  min={1}
                  max={50}
                  required
                  value={form.floor}
                  onChange={(e) =>
                    setForm({ ...form, floor: Number(e.target.value) })
                  }
                  className="field-input tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="room-capacity"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Kapasitas Tamu
                </label>
                <input
                  id="room-capacity"
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={form.capacity}
                  onChange={(e) =>
                    setForm({ ...form, capacity: Number(e.target.value) })
                  }
                  className="field-input tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="room-status"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Status Kamar
                </label>
                <select
                  id="room-status"
                  value={form.status}
                  onChange={(e) =>
                    setForm({ ...form, status: e.target.value as RoomStatus })
                  }
                  className="field-input"
                >
                  {statusOptions.map((s) => (
                    <option key={s} value={s}>
                      {s === "available"
                        ? "Tersedia"
                        : s === "occupied"
                        ? "Terisi"
                        : s === "cleaning"
                        ? "Pembersihan"
                        : "Perbaikan"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="room-desc"
                className="block text-xs font-semibold text-[var(--slate)]"
              >
                Fasilitas &amp; Catatan Kamar
              </label>
              <input
                id="room-desc"
                type="text"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Misal: Kasur King, AC, TV LED, Wi-Fi, balkon"
                className="field-input"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-secondary"
              >
                Batal
              </button>
              {!editingId && (
                <button
                  type="button"
                  disabled={saving || !form.room_number.trim()}
                  onClick={() => saveRoom(true)}
                  className="inline-flex items-center justify-center rounded-[6px] border border-[var(--teal)] bg-[var(--soft-teal-tint)] px-3.5 py-2 text-sm font-semibold text-[#175e5b] hover:bg-[#d8eeec] disabled:opacity-50 cursor-pointer"
                >
                  Simpan &amp; Tambah Lagi
                </button>
              )}
              <button type="submit" disabled={saving} className="btn-primary">
                {saving
                  ? "Menyimpan..."
                  : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Kamar"}
              </button>
            </div>
          </form>
        )}

        {/* LOWER ASYMMETRIC WORKSPACE: White Table Panel (Left 9 cols) + Clean Unboxed Activity Rail (Right 3 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Structured White Table Panel */}
          <div className="lg:col-span-8 xl:col-span-9 panel-surface overflow-hidden min-w-0">
            <div className="p-4 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  aria-label="Cari nomor kamar, tipe, atau fasilitas"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nomor kamar, tipe, atau fasilitas..."
                  className="field-input pl-9 py-1.5"
                />
              </div>

              <div className="flex items-center gap-3 overflow-x-auto">
                {[
                  { key: "all", label: "Semua", count: stats.total },
                  {
                    key: "available",
                    label: "Tersedia",
                    count: stats.available,
                  },
                  { key: "occupied", label: "Terisi", count: stats.occupied },
                  {
                    key: "cleaning",
                    label: "Pembersihan",
                    count: stats.cleaning,
                  },
                  {
                    key: "maintenance",
                    label: "Perbaikan",
                    count: stats.maintenance,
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

            {loading ? (
              <div className="p-5 divide-y divide-[var(--border)]">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="py-4">
                    <div className="h-4 bg-[#e8eeee] rounded-[4px] animate-pulse" />
                  </div>
                ))}
              </div>
            ) : rooms.length === 0 ? (
              <section className="px-6 sm:px-10 py-12">
                <div className="flex flex-col md:flex-row items-center md:items-start gap-8">
                  <BoutiqueSuiteIllustration />

                  <div className="flex-1 text-center md:text-left space-y-4">
                    <div className="space-y-1.5">
                      <h2 className="text-xl font-bold tracking-tight text-[var(--slate)]">
                        Belum Ada Unit Kamar Terdaftar
                      </h2>
                      <p className="text-sm text-[var(--ink-secondary)] leading-relaxed max-w-lg">
                        Mulai tambahkan nomor kamar, tipe, dan tarif per malam.
                        Data yang Anda masukkan langsung terhubung ke Denah
                        Kamar Front Desk dan laporan okupansi.
                      </p>
                    </div>

                    <div className="pt-1 flex flex-wrap items-center justify-center md:justify-start gap-3">
                      <button
                        type="button"
                        onClick={() => openCreate("Standard")}
                        className="btn-primary"
                      >
                        <Plus aria-hidden="true" className="w-4 h-4" />
                        <span>Tambah Kamar Pertama</span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            ) : filteredRooms.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-semibold text-[var(--slate)]">
                  Tidak ada unit kamar yang cocok dengan filter saat ini.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                  }}
                  className="btn-secondary text-xs py-1.5"
                >
                  Reset Pencarian &amp; Filter
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                        <th scope="col" className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => toggleSort("room_number")}
                            className="inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-[var(--slate)] cursor-pointer"
                          >
                            <span>Unit &amp; Kelas</span>
                            <ArrowUpDown
                              aria-hidden="true"
                              className="w-3 h-3"
                            />
                          </button>
                        </th>
                        <th scope="col" className="py-3 px-4">
                          Lantai / Kapasitas
                        </th>
                        <th scope="col" className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSort("price_per_night")}
                            className="inline-flex items-center gap-1 uppercase tracking-[0.06em] hover:text-[var(--slate)] cursor-pointer"
                          >
                            <span>Tarif / Malam</span>
                            <ArrowUpDown
                              aria-hidden="true"
                              className="w-3 h-3"
                            />
                          </button>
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
                      {paginatedRooms.map((room) => (
                        <tr
                          key={room.id}
                          className="hover:bg-[var(--surface-muted)] transition-colors"
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <RoomTypeThumbnail
                                type={room.room_type}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono-code text-sm font-semibold text-[var(--slate)]">
                                    {room.room_number}
                                  </span>
                                  <RoomTypeLabel type={room.room_type} />
                                </div>
                                {room.description && (
                                  <div className="text-xs text-[var(--ink-secondary)] truncate max-w-[240px]">
                                    {room.description}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 tabular-nums text-xs text-[var(--ink-secondary)] whitespace-nowrap">
                            Lantai {room.floor} · {room.capacity} tamu
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono-code text-xs font-semibold text-[var(--ink-primary)] whitespace-nowrap">
                            {formatRupiah(room.price_per_night)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <RoomStatusBadge status={room.status} />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            {confirmDeleteId === room.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingId === room.id}
                                  onClick={() => handleDelete(room)}
                                  className="rounded-[4px] bg-[#c53030] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#9b2c2c] disabled:opacity-50 cursor-pointer"
                                >
                                  {deletingId === room.id
                                    ? "..."
                                    : "Yakin Hapus"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-[4px] border border-[var(--border-strong)] bg-white px-2 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEdit(room)}
                                  className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                                >
                                  <Pencil
                                    aria-hidden="true"
                                    className="w-3 h-3 text-[var(--ink-secondary)]"
                                  />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(room.id)}
                                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#f5c2c7] bg-white px-2.5 py-1 text-xs font-medium text-[#9b2c2c] hover:bg-[#fdf0f1] cursor-pointer"
                                >
                                  <Trash2
                                    aria-hidden="true"
                                    className="w-3 h-3"
                                  />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <TablePagination
                  page={page}
                  totalPages={totalPages}
                  totalItems={filteredRooms.length}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              </>
            )}
          </div>

          {/* Right: Clean Unboxed Activity Rail (Layout variety — no extra card box) */}
          <aside
            aria-label="Aktivitas kamar terbaru"
            className="lg:col-span-4 xl:col-span-3 lg:border-l lg:border-[var(--border)] lg:pl-6 space-y-4"
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
              <Activity
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--teal)]"
              />
              <span>Aktivitas Terbaru</span>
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
            ) : recentActivities.length === 0 ? (
              <div className="border-t border-[var(--border)] pt-4 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--slate)]">
                  Belum ada aktivitas kamar.
                </p>
                <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                  Penambahan kamar dan perubahan status dari database akan
                  tercatat otomatis di sini.
                </p>
              </div>
            ) : (
              <ol className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {recentActivities.map((item) => (
                  <li key={item.id} className="py-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--slate)]">
                        Kamar{" "}
                        <span className="font-mono-code">
                          {item.room_number}
                        </span>
                      </span>
                      <span className="font-mono-code text-[10px] text-[var(--ink-secondary)]">
                        {formatActivityTime(item.timestamp)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-[var(--ink-secondary)]">
                        {item.action}
                      </span>
                      <RoomStatusBadge status={item.status} />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
