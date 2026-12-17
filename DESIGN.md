# Design System — Yeoyu

## Concept: Modern Clean Hotel Management System

- **Identity:** Modern, clean, fresh, dan profesional seperti software PMS hotel sungguhan — bebas gradient berlebihan, bebas shadow tebal, dan bebas kartu bertumpuk untuk setiap elemen.
- **Navigation Shell:** Fixed Slate Sidebar (`#263B40`, `w-60`) dengan menu aktif Teal (`#278C88`) + Crisp White Top Navbar (`#FFFFFF`, `border-b #E2E8E8`) yang responsif menjadi drawer mobile (`Esc` & `aria-modal`).
- **Layout Variety:** Kombinasi panel horizontal terbagi (Grafik Okupansi + Kategori Kamar), tabel putih terstruktur dengan pagination (`TablePagination`), strip metrik tanpa card (halaman Staf & filter Laporan), dan rail aktivitas/distribusi tanpa kotak berlebih di sisi kanan/kiri.

## Color Palette (Slate + Teal)

| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#F5F7F7` | Background utama aplikasi |
| `--slate` | `#263B40` | Sidebar, heading penting, elemen struktural utama |
| `--teal` | `#278C88` | Tombol utama, navigasi aktif, elemen interaktif, focus ring |
| `--soft-teal` | `#B9DEDA` | Highlight, border aksen, background pendukung (`#EAF5F4`) |
| `--surface` | `#FFFFFF` | Area konten, tabel, panel, dan formulir |
| `--ink-primary` | `#263238` | Teks utama |
| `--ink-secondary` | `#718096` | Teks sekunder & label metadata |
| `--border` | `#E2E8E8` | Garis pemisah & border panel |

## Typography

- **Primary UI Sans:** `Plus Jakarta Sans` (modern, bersih, tanpa font dekoratif).
- **Monospace Data:** `JetBrains Mono` (`.font-mono-code`) untuk nomor kamar, kode booking, NIK, telepon, dan nominal Rupiah (`tabular-nums`).

## Shared Components & Standards

- **Visuals (`RoomVisuals.tsx`):** `OccupancyDonutChart` (Tersedia `#278C88`, Terisi `#2B6CB0`, Perawatan `#D69E2E`), `RoomTypeThumbnail` (4 denah unik Standard/Superior/Deluxe/Suite), `BoutiqueSuiteIllustration` (empty state interior hotel), dan `TablePagination`.
- **Accessibility & Print:** Seluruh `<label htmlFor>` terikat `id`, `<th scope="col">`, `role="status" aria-live="polite"` pada notifikasi, `Esc` pada drawer/folio, dan `@media print` dengan `print:pl-0` + `print-color-adjust: exact`.
