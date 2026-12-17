"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BadgeCheck,
  BedDouble,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FileBarChart2,
  LogOut,
  Menu,
  Users,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/types";
import { RoleBadge } from "./StatusBadge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getNavForRole(role: SessionUser["role"]): NavItem[] {
  if (role === "admin") {
    return [
      { href: "/admin", label: "Master Data Kamar", icon: BedDouble },
      { href: "/admin/payments", label: "Manajemen Pembayaran", icon: CreditCard },
      { href: "/admin/users", label: "Staf & Hak Akses", icon: Users },
    ];
  }
  if (role === "manajer") {
    return [
      { href: "/manajer", label: "Laporan & Monitoring", icon: FileBarChart2 },
    ];
  }
  return [
    { href: "/petugas", label: "Front Desk & Reservasi", icon: ClipboardList },
    { href: "/petugas/payments", label: "Verifikasi Pembayaran", icon: BadgeCheck },
  ];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "ST";
}

function getTodayLabel(): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date());
}

export function AppShell({
  user,
  title,
  subtitle,
  actions,
  children,
}: {
  user: SessionUser;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = getNavForRole(user.role);
  const initials = getInitials(user.name);
  const todayLabel = getTodayLabel();

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[var(--slate)] focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Langsung ke konten utama
      </a>

      {/* Fixed Slate Sidebar (#263B40) */}
      <aside className="no-print hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 bg-[var(--slate)] text-[var(--ink-on-slate)] border-r border-[var(--slate-deep)]">
        <div className="h-16 flex items-center px-5 border-b border-[var(--slate-border)]">
          <div className="leading-none min-w-0">
            <div className="font-brand text-[26px] text-white truncate">
              Yeoyu
            </div>
            <div className="text-[10px] uppercase tracking-[0.18em] text-[var(--ink-on-slate-muted)] mt-1 truncate">
              Hotel Management
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Menu utama">
          <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ink-on-slate-muted)]">
            Operasional
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-[6px] px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  active
                    ? "bg-[var(--teal)] text-white"
                    : "text-[#d5e3e4] hover:bg-[var(--slate-hover)] hover:text-white"
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className={`w-4 h-4 shrink-0 ${
                    active ? "text-white" : "text-[var(--soft-teal)]"
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[var(--slate-border)] bg-[var(--slate-deep)] space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[6px] bg-[var(--teal)]/25 border border-[var(--soft-teal)]/30 text-[var(--soft-teal)] font-mono-code text-xs font-semibold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-xs font-semibold text-white truncate">
                {user.name}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <RoleBadge role={user.role} onDark />
                <span className="text-[10px] text-[var(--ink-on-slate-muted)] truncate">
                  · @{user.username}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[6px] border border-[var(--slate-border)] bg-[var(--slate)] px-3 py-1.5 text-xs font-medium text-[#dce8e9] hover:bg-[var(--slate-hover)] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
          >
            <LogOut aria-hidden="true" className="w-3.5 h-3.5" />
            <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
          className="no-print fixed inset-0 z-50 lg:hidden"
        >
          <div
            className="fixed inset-0 bg-[#1e2f33]/50"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-64 bg-[var(--slate)] text-[var(--ink-on-slate)] flex flex-col z-10 shadow-xl">
            <div className="h-16 flex items-center justify-between px-5 border-b border-[var(--slate-border)]">
              <div className="leading-none">
                <div className="font-brand text-[24px] text-white">Yeoyu</div>
                <div className="text-[9px] uppercase tracking-[0.18em] text-[var(--ink-on-slate-muted)] mt-1">
                  Hotel Management
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup menu"
                className="p-1.5 rounded-[6px] text-[var(--ink-on-slate-muted)] hover:bg-[var(--slate-hover)] cursor-pointer"
              >
                <X aria-hidden="true" className="w-4 h-4" />
              </button>
            </div>
            <nav
              className="flex-1 px-3 py-4 space-y-1"
              aria-label="Menu mobile"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-[6px] px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-[var(--teal)] text-white"
                        : "text-[#d5e3e4] hover:bg-[var(--slate-hover)]"
                    }`}
                  >
                    <Icon aria-hidden="true" className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-4 border-t border-[var(--slate-border)] bg-[var(--slate-deep)] space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-[6px] bg-[var(--teal)]/25 text-[var(--soft-teal)] font-mono-code text-xs font-semibold flex items-center justify-center">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {user.name}
                  </div>
                  <RoleBadge role={user.role} onDark />
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="w-full inline-flex items-center justify-center gap-2 rounded-[6px] border border-[var(--slate-border)] bg-[var(--slate)] px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
              >
                <LogOut aria-hidden="true" className="w-3.5 h-3.5" />
                <span>{loggingOut ? "Keluar..." : "Keluar"}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 print:pl-0 flex flex-col min-w-0">
        {/* Crisp White Top Navbar */}
        <header className="no-print sticky top-0 z-20 bg-[var(--surface)] border-b border-[var(--border)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden p-2 rounded-[6px] border border-[var(--border-strong)] bg-white text-[var(--slate)] hover:bg-[var(--bg-canvas)] cursor-pointer"
              >
                <Menu aria-hidden="true" className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--slate)] truncate">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs sm:text-sm text-[var(--ink-secondary)] truncate mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0 flex items-center gap-3">
              <div className="hidden xl:inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--soft-teal-tint)] border border-[var(--soft-teal)] px-2.5 py-1 text-xs font-medium text-[var(--slate)] tabular-nums">
                <CalendarDays
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-[var(--teal)]"
                />
                <span>{todayLabel}</span>
              </div>
              {actions && <div className="flex items-center gap-2">{actions}</div>}
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 print:p-0"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
