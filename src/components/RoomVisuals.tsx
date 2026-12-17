import { ChevronLeft, ChevronRight } from "lucide-react";
import type { RoomType } from "@/lib/types";

export function OccupancyDonutChart({
  available,
  occupied,
  care,
  total,
}: {
  available: number;
  occupied: number;
  care: number;
  total: number;
}) {
  const size = 120;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const occPct = total > 0 ? Math.round((occupied / total) * 100) : 0;

  const availLen = total > 0 ? (available / total) * circumference : 0;
  const occLen = total > 0 ? (occupied / total) * circumference : 0;
  const careLen = total > 0 ? (care / total) * circumference : 0;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        role="img"
        aria-label={`Grafik okupansi: ${occupied} terisi, ${available} tersedia, ${care} dalam perawatan dari ${total} kamar`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e2e8e8"
          strokeWidth={strokeWidth}
        />
        {total > 0 && (
          <>
            {/* Tersedia (Teal) */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#278c88"
              strokeWidth={strokeWidth}
              strokeDasharray={`${availLen} ${circumference}`}
              strokeDashoffset={0}
              className="transition-all duration-300"
            />
            {/* Terisi (Slate Blue) */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#2b6cb0"
              strokeWidth={strokeWidth}
              strokeDasharray={`${occLen} ${circumference}`}
              strokeDashoffset={-availLen}
              className="transition-all duration-300"
            />
            {/* Perawatan / Pembersihan (Amber) */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="#d69e2e"
              strokeWidth={strokeWidth}
              strokeDasharray={`${careLen} ${circumference}`}
              strokeDashoffset={-(availLen + occLen)}
              className="transition-all duration-300"
            />
          </>
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-2xl font-bold leading-none tabular-nums text-[var(--slate)]">
          {occPct}%
        </span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--ink-secondary)] mt-1">
          Okupansi
        </span>
      </div>
    </div>
  );
}

export function RoomTypeThumbnail({
  type,
  size = "sm",
}: {
  type: RoomType | string;
  size?: "sm" | "md";
}) {
  const dims = size === "md" ? "w-14 h-10" : "w-11 h-8";

  if (type === "Suite") {
    return (
      <svg
        viewBox="0 0 56 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${dims} shrink-0 rounded-[4px] border border-[#b9deda] bg-[#eaf5f4]`}
      >
        <rect x="6" y="10" width="22" height="20" rx="1.5" fill="#fff" stroke="#263b40" strokeWidth="1.2" />
        <rect x="9" y="13" width="7" height="5" rx="1" fill="#eaf5f4" stroke="#278c88" strokeWidth="1" />
        <rect x="18" y="13" width="7" height="5" rx="1" fill="#eaf5f4" stroke="#278c88" strokeWidth="1" />
        <rect x="7" y="23" width="20" height="6" fill="#263b40" />
        <rect x="33" y="15" width="16" height="9" rx="1.5" fill="#fff" stroke="#278c88" strokeWidth="1.2" />
        <circle cx="41" cy="28" r="2.2" fill="#278c88" />
      </svg>
    );
  }

  if (type === "Deluxe") {
    return (
      <svg
        viewBox="0 0 56 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${dims} shrink-0 rounded-[4px] border border-[#c4d8e8] bg-[#ebf2f7]`}
      >
        <rect x="8" y="11" width="24" height="19" rx="1.5" fill="#fff" stroke="#234866" strokeWidth="1.2" />
        <rect x="11" y="14" width="8" height="4.5" rx="1" fill="#ebf2f7" stroke="#234866" strokeWidth="1" />
        <rect x="21" y="14" width="8" height="4.5" rx="1" fill="#ebf2f7" stroke="#234866" strokeWidth="1" />
        <rect x="9" y="23" width="22" height="6" fill="#234866" />
        <rect x="37" y="13" width="11" height="17" rx="4" fill="#fff" stroke="#234866" strokeWidth="1.2" />
      </svg>
    );
  }

  if (type === "Superior") {
    return (
      <svg
        viewBox="0 0 56 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className={`${dims} shrink-0 rounded-[4px] border border-[#b9deda] bg-[#f0f9f8]`}
      >
        <line x1="8" y1="8" x2="48" y2="8" stroke="#278c88" strokeWidth="1.4" strokeDasharray="4 2" />
        <rect x="14" y="13" width="28" height="18" rx="1.5" fill="#fff" stroke="#278c88" strokeWidth="1.2" />
        <rect x="18" y="16" width="9" height="4.5" rx="1" fill="#eaf5f4" stroke="#278c88" strokeWidth="1" />
        <rect x="29" y="16" width="9" height="4.5" rx="1" fill="#eaf5f4" stroke="#278c88" strokeWidth="1" />
        <rect x="15" y="24" width="26" height="6" fill="#278c88" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 56 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${dims} shrink-0 rounded-[4px] border border-[#d4dfdf] bg-[#f3f6f6]`}
    >
      <rect x="15" y="11" width="26" height="19" rx="1.5" fill="#fff" stroke="#4a5b62" strokeWidth="1.2" />
      <rect x="19" y="14" width="18" height="4.5" rx="1" fill="#f3f6f6" stroke="#4a5b62" strokeWidth="1" />
      <rect x="16" y="23" width="24" height="6" fill="#4a5b62" />
    </svg>
  );
}

export function BoutiqueSuiteIllustration() {
  return (
    <svg
      width="156"
      height="120"
      viewBox="0 0 156 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="10"
        y="10"
        width="136"
        height="100"
        rx="4"
        fill="#f5f7f7"
        stroke="#cbd5d5"
        strokeWidth="1.2"
      />
      <line x1="10" y1="78" x2="146" y2="78" stroke="#e2e8e8" strokeWidth="1" />
      {/* Modern hotel headboard */}
      <rect
        x="36"
        y="30"
        width="84"
        height="48"
        rx="3"
        fill="#eaf5f4"
        stroke="#263b40"
        strokeWidth="1.3"
      />
      <line x1="44" y1="38" x2="112" y2="38" stroke="#b9deda" strokeWidth="1.5" />
      {/* Pillows */}
      <rect
        x="48"
        y="50"
        width="26"
        height="14"
        rx="2.5"
        fill="#ffffff"
        stroke="#263b40"
        strokeWidth="1.2"
      />
      <rect
        x="82"
        y="50"
        width="26"
        height="14"
        rx="2.5"
        fill="#ffffff"
        stroke="#263b40"
        strokeWidth="1.2"
      />
      {/* Bed base & Teal runner */}
      <rect
        x="30"
        y="65"
        width="96"
        height="24"
        rx="2"
        fill="#ffffff"
        stroke="#263b40"
        strokeWidth="1.3"
      />
      <rect x="31" y="78" width="94" height="10" fill="#278c88" />
      <line x1="38" y1="89" x2="38" y2="98" stroke="#263b40" strokeWidth="2" />
      <line x1="118" y1="89" x2="118" y2="98" stroke="#263b40" strokeWidth="2" />
      {/* Wall lamps */}
      <rect x="20" y="38" width="8" height="12" rx="1.5" fill="#b9deda" stroke="#278c88" strokeWidth="1.1" />
      <rect x="128" y="38" width="8" height="12" rx="1.5" fill="#b9deda" stroke="#278c88" strokeWidth="1.1" />
      {/* Room plaque */}
      <rect
        x="65"
        y="16"
        width="26"
        height="10"
        rx="2"
        fill="#263b40"
      />
      <line x1="71" y1="21" x2="85" y2="21" stroke="#b9deda" strokeWidth="1.5" />
    </svg>
  );
}

export function TablePagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalItems === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);

  return (
    <div className="no-print px-4 py-3 border-t border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-between gap-3 text-xs text-[var(--ink-secondary)]">
      <span className="tabular-nums">
        Menampilkan <strong className="text-[var(--ink-primary)]">{start}–{end}</strong> dari{" "}
        <strong className="text-[var(--ink-primary)]">{totalItems}</strong> data
      </span>
      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Halaman sebelumnya"
            className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] disabled:opacity-45 cursor-pointer"
          >
            <ChevronLeft aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <span className="px-2 font-mono-code text-xs text-[var(--ink-primary)]">
            {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Halaman berikutnya"
            className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-canvas)] disabled:opacity-45 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight aria-hidden="true" className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
