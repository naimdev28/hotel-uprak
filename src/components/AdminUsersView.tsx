"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { RoleBadge, UserActiveBadge } from "./StatusBadge";
import { TablePagination } from "./RoomVisuals";
import type { SessionUser, UserRecord, UserRole } from "@/lib/types";

const PAGE_SIZE = 10;

interface UserFormState {
  name: string;
  username: string;
  email: string;
  password: string;
  role: UserRole;
  is_active: boolean;
}

const EMPTY_USER_FORM: UserFormState = {
  name: "",
  username: "",
  email: "",
  password: "",
  role: "petugas",
  is_active: true,
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "ST";
}

function formatCreated(ts?: string): string {
  if (!ts) return "-";
  const d = new Date(ts.includes("T") ? ts : ts.replace(" ", "T"));
  if (Number.isNaN(d.getTime())) return ts;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function AdminUsersView({ user }: { user: SessionUser }) {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_USER_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/users");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat pengguna.");
      setUsers(data.users || []);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data pengguna."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter]);

  function openCreate(presetRole?: UserRole) {
    setEditingId(null);
    setForm({ ...EMPTY_USER_FORM, role: presetRole || "petugas" });
    setShowForm(true);
    setConfirmDeleteId(null);
    setError(null);
    setNotice(null);
  }

  function openEdit(target: UserRecord) {
    setEditingId(target.id);
    setForm({
      name: target.name,
      username: target.username,
      email: target.email,
      password: "",
      role: target.role,
      is_active: Boolean(target.is_active),
    });
    setShowForm(true);
    setConfirmDeleteId(null);
    setError(null);
    setNotice(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const url = editingId ? `/api/users/${editingId}` : "/api/users";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan pengguna.");

      setShowForm(false);
      setEditingId(null);
      setNotice(
        editingId
          ? `Akun ${form.name} berhasil diperbarui.`
          : `Akun staf ${form.name} berhasil ditambahkan.`
      );
      await loadUsers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan pengguna.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(target: UserRecord) {
    setDeletingId(target.id);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/users/${target.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menghapus pengguna.");
      setConfirmDeleteId(null);
      setNotice(`Akun ${target.name} berhasil dihapus.`);
      await loadUsers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal menghapus pengguna.");
    } finally {
      setDeletingId(null);
    }
  }

  const roleCounts = useMemo(
    () => ({
      all: users.length,
      active: users.filter((u) => Boolean(u.is_active)).length,
      admin: users.filter((u) => u.role === "admin").length,
      manajer: users.filter((u) => u.role === "manajer").length,
      petugas: users.filter((u) => u.role === "petugas").length,
    }),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchRole = roleFilter === "all" || u.role === roleFilter;
      const matchQuery =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);
      return matchRole && matchQuery;
    });
  }, [users, roleFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const paginatedUsers = filteredUsers.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const recentUsers = useMemo(
    () => [...users].sort((a, b) => b.id - a.id).slice(0, 5),
    [users]
  );

  return (
    <AppShell
      user={user}
      title="Staf & Hak Akses"
      subtitle="Kelola tim operasional hotel — pembagian peran Admin, Petugas Front Desk, dan Manajer."
      actions={
        <button
          type="button"
          onClick={() => openCreate()}
          className="btn-primary"
        >
          <Plus aria-hidden="true" className="w-4 h-4" />
          <span>Tambah Staf</span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* TOP HORIZONTAL METRIC STRIP (Unboxed directly on canvas — layout variety!) */}
        <section
          aria-label="Ringkasan tim operasional"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 border-y border-[var(--border)] py-5"
        >
          <div className="lg:col-span-4 lg:border-r lg:border-[var(--border)] lg:pr-6 flex items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
                <Users
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--teal)]"
                />
                <span>Total Staf</span>
              </div>
              <div className="text-3xl font-bold leading-none tabular-nums text-[var(--slate)] mt-2">
                {roleCounts.all}
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="font-semibold text-[#175e5b] tabular-nums">
                {roleCounts.active} aktif
              </div>
              <div className="text-[var(--ink-secondary)] mt-0.5 tabular-nums">
                {roleCounts.all - roleCounts.active} nonaktif
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:divide-x sm:divide-[var(--border)] items-center">
            {[
              {
                role: "admin" as UserRole,
                label: "Admin",
                desc: "Kamar & akses staf",
                count: roleCounts.admin,
                icon: ShieldCheck,
              },
              {
                role: "petugas" as UserRole,
                label: "Petugas",
                desc: "Front desk & tamu",
                count: roleCounts.petugas,
                icon: ClipboardList,
              },
              {
                role: "manajer" as UserRole,
                label: "Manajer",
                desc: "Okupansi & laporan",
                count: roleCounts.manajer,
                icon: BarChart3,
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.role}
                  className={`flex items-center justify-between gap-3 ${
                    idx > 0 ? "sm:pl-5" : ""
                  }`}
                >
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
                      <Icon
                        aria-hidden="true"
                        className="w-3.5 h-3.5 text-[var(--teal)]"
                      />
                      <span>{item.label}</span>
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="font-mono-code text-xl font-bold text-[var(--slate)]">
                        {item.count}
                      </span>
                      <span className="text-[11px] text-[var(--ink-secondary)]">
                        {item.desc}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreate(item.role)}
                    title={`Tambah akun ${item.label}`}
                    aria-label={`Tambah akun ${item.label}`}
                    className="p-1.5 rounded-[4px] border border-[var(--border-strong)] bg-white text-[var(--teal)] hover:bg-[var(--teal)] hover:border-[var(--teal)] hover:text-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Plus aria-hidden="true" className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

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

        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="panel-elevated animate-panel-in p-6 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
              <h2 className="text-base font-bold text-[var(--slate)]">
                {editingId ? "Edit Akun Staf" : "Tambah Akun Staf Baru"}
              </h2>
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
                  htmlFor="user-name"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Nama Lengkap
                </label>
                <input
                  id="user-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Nama staf"
                  className="field-input"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="user-username"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Username
                </label>
                <input
                  id="user-username"
                  type="text"
                  required
                  disabled={Boolean(editingId)}
                  value={form.username}
                  onChange={(e) =>
                    setForm({ ...form, username: e.target.value })
                  }
                  placeholder="username"
                  className="field-input font-mono-code"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="user-email"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Email
                </label>
                <input
                  id="user-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="nama@yeoyu.hotel"
                  className="field-input"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="user-role"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  Peran
                </label>
                <select
                  id="user-role"
                  value={form.role}
                  onChange={(e) =>
                    setForm({ ...form, role: e.target.value as UserRole })
                  }
                  className="field-input"
                >
                  <option value="admin">Admin</option>
                  <option value="manajer">Manajer</option>
                  <option value="petugas">Petugas</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="user-password"
                  className="block text-xs font-semibold text-[var(--slate)]"
                >
                  {editingId ? "Password Baru (opsional)" : "Password"}
                </label>
                <input
                  id="user-password"
                  type="password"
                  required={!editingId}
                  minLength={6}
                  value={form.password}
                  onChange={(e) =>
                    setForm({ ...form, password: e.target.value })
                  }
                  placeholder={
                    editingId
                      ? "Kosongkan jika tidak diubah"
                      : "Minimal 6 karakter"
                  }
                  className="field-input"
                />
              </div>

              {editingId && (
                <div className="flex items-end pb-2">
                  <label
                    htmlFor="user-active"
                    className="inline-flex items-center gap-2 text-sm cursor-pointer"
                  >
                    <input
                      id="user-active"
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.checked })
                      }
                      className="rounded border-[var(--border-strong)] accent-[var(--teal)]"
                    />
                    <span>Akun Aktif</span>
                  </label>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn-secondary"
              >
                Batal
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? "Menyimpan..." : "Simpan Akun"}
              </button>
            </div>
          </form>
        )}

        {/* LOWER ASYMMETRIC WORKSPACE */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 xl:col-span-9 panel-surface overflow-hidden min-w-0">
            <div className="p-4 border-b border-[var(--border)] bg-[var(--surface-muted)] flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-[var(--ink-secondary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  aria-label="Cari nama, username, atau email staf"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, username, atau email..."
                  className="field-input pl-9 py-1.5"
                />
              </div>

              <div className="flex items-center gap-3 overflow-x-auto">
                {[
                  { key: "all", label: "Semua", count: roleCounts.all },
                  { key: "admin", label: "Admin", count: roleCounts.admin },
                  {
                    key: "petugas",
                    label: "Petugas",
                    count: roleCounts.petugas,
                  },
                  {
                    key: "manajer",
                    label: "Manajer",
                    count: roleCounts.manajer,
                  },
                ].map((tab) => {
                  const active = roleFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setRoleFilter(tab.key)}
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

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)] text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)]">
                    <th scope="col" className="py-3 px-4">
                      Staf
                    </th>
                    <th scope="col" className="py-3 px-4">
                      Email
                    </th>
                    <th scope="col" className="py-3 px-4">
                      Peran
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
                  {loading ? (
                    Array.from({ length: 3 }).map((_, idx) => (
                      <tr key={idx}>
                        <td colSpan={5} className="py-4 px-4">
                          <div className="h-4 bg-[#e8eeee] rounded-[4px] animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : paginatedUsers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 px-4 text-center text-sm text-[var(--ink-secondary)]"
                      >
                        Tidak ada akun staf yang cocok.
                      </td>
                    </tr>
                  ) : (
                    paginatedUsers.map((u) => (
                      <tr
                        key={u.id}
                        className="hover:bg-[var(--surface-muted)] transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-[5px] bg-[var(--soft-teal-tint)] border border-[var(--soft-teal)] text-[var(--slate)] font-mono-code text-xs font-semibold flex items-center justify-center shrink-0">
                              {getInitials(u.name)}
                            </div>
                            <div>
                              <div className="font-semibold text-[var(--slate)]">
                                {u.name}
                                {u.id === user.id && (
                                  <span className="ml-1.5 text-xs text-[var(--ink-secondary)] font-normal">
                                    (Anda)
                                  </span>
                                )}
                              </div>
                              <div className="font-mono-code text-xs text-[var(--ink-secondary)]">
                                @{u.username}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[var(--ink-secondary)]">
                          {u.email}
                        </td>
                        <td className="py-3.5 px-4">
                          <RoleBadge role={u.role} />
                        </td>
                        <td className="py-3.5 px-4">
                          <UserActiveBadge active={Boolean(u.is_active)} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {confirmDeleteId === u.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === u.id}
                                onClick={() => handleDelete(u)}
                                className="rounded-[4px] bg-[#c53030] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#9b2c2c] disabled:opacity-50 cursor-pointer"
                              >
                                {deletingId === u.id ? "..." : "Yakin Hapus"}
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
                                onClick={() => openEdit(u)}
                                className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] cursor-pointer"
                              >
                                <Pencil
                                  aria-hidden="true"
                                  className="w-3 h-3 text-[var(--ink-secondary)]"
                                />
                                <span>Edit</span>
                              </button>
                              {u.id !== user.id && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(u.id)}
                                  className="inline-flex items-center gap-1 rounded-[4px] border border-[#f5c2c7] bg-white px-2.5 py-1 text-xs font-medium text-[#9b2c2c] hover:bg-[#fdf0f1] cursor-pointer"
                                >
                                  <Trash2
                                    aria-hidden="true"
                                    className="w-3 h-3"
                                  />
                                  <span>Hapus</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              page={page}
              totalPages={totalPages}
              totalItems={filteredUsers.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>

          {/* Right Unboxed Rail: Recent Accounts */}
          <aside
            aria-label="Staf terdaftar terbaru"
            className="lg:col-span-4 xl:col-span-3 lg:border-l lg:border-[var(--border)] lg:pl-6 space-y-4"
          >
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
              <Activity
                aria-hidden="true"
                className="w-3.5 h-3.5 text-[var(--teal)]"
              />
              <span>Akun Terbaru</span>
            </div>

            <ol className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
              {recentUsers.map((u) => (
                <li key={u.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--slate)] truncate">
                      {u.name}
                    </span>
                    <span className="font-mono-code text-[10px] text-[var(--ink-secondary)] shrink-0">
                      {formatCreated(u.created_at)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-code text-[11px] text-[var(--ink-secondary)]">
                      @{u.username}
                    </span>
                    <RoleBadge role={u.role} />
                  </div>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      </div>
    </AppShell>
  );
}
