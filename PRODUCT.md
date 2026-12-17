# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js with MySQL (Laragon)

## Users

- **Admin:** Staf yang mengelola akun pengguna (Admin, Manajer, Petugas) serta master data kamar hotel.
- **Petugas:** Staf operasional yang menangani transaksi reservasi, check-in, dan check-out tamu.
- **Manajer:** Pengawas yang memantau operasional harian dan meninjau laporan hotel.

## Product Purpose

Aplikasi manajemen internal hotel berbasis web (`hotel-uprak`) untuk membantu staf hotel mengelola master data kamar, transaksi reservasi/check-in/check-out, serta monitoring dan pelaporan secara terpusat berdasarkan hak akses peran.

## Positioning

Sistem operasional internal hotel yang memisahkan tanggung jawab Admin, Petugas, dan Manajer secara tegas, dijalankan dengan Next.js dan database MySQL di Laragon serta autentikasi login berbasis password hashing.

## Operating Context

- Digunakan secara internal oleh staf hotel (wajib login; tidak ada halaman publik untuk tamu).
- Dijalankan dan diuji di lingkungan lokal Windows menggunakan database MySQL pada Laragon dalam konteks ujian praktik.

## Capabilities and Constraints

- **Autentikasi:** Wajib login; password harus menggunakan hashing dan terhubung ke database MySQL (Laragon).
- **Hak Akses 3 Peran:**
  - `admin`: kelola pengguna dan master data kamar.
  - `petugas`: kelola transaksi reservasi, check-in, dan check-out.
  - `manajer`: akses laporan dan monitoring operasional.
- **Cakupan:** Murni aplikasi internal (tanpa halaman katalog/booking publik untuk tamu).
- **Nama Hotel:** Yeoyu
- **Belum Ditentukan (Open Decisions):** Rincian skema tambahan dan format ekspor lanjutan jika diperlukan.

## Evidence on Hand

- Repositori saat ini masih kosong (greenfield); belum ada kode aplikasi, aset merek, atau data kamar nyata.
- Jangan mengarang klaim bisnis, testimoni, atau aset merek permanen yang belum dikonfirmasi pengguna.

## Product Principles

1. **Pemisahan peran yang tegas:** Setiap peran hanya mengakses menu, data, dan aksi yang sesuai tanggung jawabnya.
2. **Keamanan login wajib sejak awal:** Autentikasi terhubung ke database dengan password hashing, tanpa pengecualian.
3. **Alur operasional cepat dan jelas:** Transaksi reservasi, check-in, check-out, dan pengelolaan kamar dirancang agar mudah dipindai dan minim kesalahan input.
4. **Laporan selaras dengan data operasional:** Monitoring Manajer mencerminkan data kamar dan transaksi aktual dari Admin dan Petugas.
