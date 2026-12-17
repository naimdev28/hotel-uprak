CREATE DATABASE IF NOT EXISTS hotel_uprak
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE hotel_uprak;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  username VARCHAR(50) NOT NULL UNIQUE,
  email VARCHAR(120) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'manajer', 'petugas') NOT NULL DEFAULT 'petugas',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  room_number VARCHAR(20) NOT NULL UNIQUE,
  room_type ENUM('Standard', 'Superior', 'Deluxe', 'Suite') NOT NULL DEFAULT 'Standard',
  floor INT NOT NULL DEFAULT 1,
  capacity INT NOT NULL DEFAULT 2,
  price_per_night INT NOT NULL,
  status ENUM('available', 'occupied', 'cleaning', 'maintenance') NOT NULL DEFAULT 'available',
  description TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  booking_code VARCHAR(32) NOT NULL UNIQUE,
  room_id INT NOT NULL,
  guest_name VARCHAR(120) NOT NULL,
  guest_phone VARCHAR(30) NOT NULL,
  guest_email VARCHAR(120) NULL,
  guest_id_number VARCHAR(40) NOT NULL DEFAULT '-',
  guest_count INT NOT NULL DEFAULT 1,
  check_in_date DATE NOT NULL,
  check_out_date DATE NOT NULL,
  nights INT NOT NULL,
  total_price INT NOT NULL,
  status ENUM('reserved', 'checked_in', 'checked_out', 'cancelled') NOT NULL DEFAULT 'reserved',
  notes TEXT NULL,
  handled_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_reservations_room FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE RESTRICT,
  CONSTRAINT fk_reservations_user FOREIGN KEY (handled_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_settings (
  id INT PRIMARY KEY DEFAULT 1,
  qris_image_url TEXT NULL,
  qris_pathname VARCHAR(255) NULL,
  qris_merchant_name VARCHAR(120) NULL,
  qris_notes TEXT NULL,
  is_qris_active TINYINT(1) NOT NULL DEFAULT 0,
  updated_by INT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_settings_user FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bank_accounts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  bank_name VARCHAR(100) NOT NULL,
  account_number VARCHAR(60) NOT NULL,
  account_holder VARCHAR(120) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_bank_accounts_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT NOT NULL,
  payment_method ENUM('qris', 'bank_transfer') NOT NULL,
  bank_account_id INT NULL,
  bank_name_snapshot VARCHAR(100) NULL,
  account_number_snapshot VARCHAR(60) NULL,
  account_holder_snapshot VARCHAR(120) NULL,
  amount INT NOT NULL,
  payer_name VARCHAR(120) NULL,
  proof_url TEXT NULL,
  proof_pathname VARCHAR(255) NULL,
  proof_content_type VARCHAR(100) NULL,
  status ENUM('pending_payment', 'pending_verification', 'paid', 'expired', 'failed', 'rejected') NOT NULL DEFAULT 'pending_verification',
  gateway_provider VARCHAR(30) NULL,
  gateway_order_id VARCHAR(100) NULL UNIQUE,
  gateway_transaction_id VARCHAR(100) NULL,
  gateway_bank VARCHAR(40) NULL,
  va_number VARCHAR(80) NULL,
  biller_code VARCHAR(40) NULL,
  qr_code_url TEXT NULL,
  qr_string TEXT NULL,
  expires_at TIMESTAMP NULL,
  paid_at TIMESTAMP NULL,
  gateway_raw_status VARCHAR(40) NULL,
  notes TEXT NULL,
  verification_note TEXT NULL,
  verified_by INT NULL,
  verified_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_payments_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_bank FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL,
  CONSTRAINT fk_payments_verifier FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
