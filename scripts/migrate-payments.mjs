import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

function loadEnvFile() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnvFile();

function shouldUseSsl(host, parsedUrl) {
  if (process.env.DB_SSL === "false") return false;
  if (process.env.DB_SSL === "true") return true;
  if (parsedUrl?.searchParams.get("ssl") || parsedUrl?.searchParams.get("sslmode")) {
    return (
      parsedUrl.searchParams.get("ssl") !== "false" &&
      parsedUrl.searchParams.get("sslmode") !== "disable"
    );
  }
  return host.endsWith(".tidbcloud.com");
}

function getDbConfig() {
  const connectionUrl =
    process.env.DATABASE_URL ||
    process.env.TIDB_URL ||
    process.env.MYSQL_PUBLIC_URL ||
    process.env.MYSQL_URL;

  if (connectionUrl) {
    const parsed = new URL(connectionUrl);
    const host = parsed.hostname;
    return {
      host,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, "") || "test",
      ...(shouldUseSsl(host, parsed)
        ? { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true } }
        : {}),
    };
  }

  const host = process.env.DB_HOST || process.env.MYSQLHOST || "127.0.0.1";
  return {
    host,
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    user: process.env.DB_USER || process.env.MYSQLUSER || "root",
    password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || "",
    database: process.env.DB_NAME || process.env.MYSQLDATABASE || "hotel_uprak",
    ...(shouldUseSsl(host)
      ? { ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true } }
      : {}),
  };
}

async function main() {
  const cfg = getDbConfig();
  console.log(`Menjalankan migrasi tabel pembayaran ke ${cfg.host}:${cfg.port}/${cfg.database}...`);
  const conn = await mysql.createConnection({
    ...cfg,
    multipleStatements: true,
  });

  try {
    await conn.query(`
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
        proof_url TEXT NOT NULL,
        proof_pathname VARCHAR(255) NULL,
        proof_content_type VARCHAR(100) NULL,
        status ENUM('pending_verification', 'paid', 'rejected') NOT NULL DEFAULT 'pending_verification',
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
    `);

    const [tables] = await conn.query("SHOW TABLES");
    console.log("Migrasi selesai tanpa mengubah data lama. Tabel aktif:", tables.map((r) => Object.values(r)[0]).join(", "));
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan migrasi pembayaran:", err.message);
  process.exit(1);
});
