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
  console.log(`Menjalankan migrasi payment gateway (Midtrans) ke ${cfg.host}:${cfg.port}/${cfg.database}...`);
  const conn = await mysql.createConnection(cfg);

  try {
    const [cols] = await conn.query("SHOW COLUMNS FROM payments");
    const colNames = new Set(cols.map((c) => c.Field));

    // 1. Allow proof_url to be NULL for online gateway transactions
    await conn.query("ALTER TABLE payments MODIFY COLUMN proof_url TEXT NULL");

    // 2. Expand status ENUM to cover gateway & manual statuses cleanly
    await conn.query(
      "ALTER TABLE payments MODIFY COLUMN status ENUM('pending_payment', 'pending_verification', 'paid', 'expired', 'failed', 'rejected') NOT NULL DEFAULT 'pending_verification'"
    );

    const additions = [
      ["gateway_provider", "VARCHAR(30) NULL AFTER status"],
      ["gateway_order_id", "VARCHAR(100) NULL AFTER gateway_provider"],
      ["gateway_transaction_id", "VARCHAR(100) NULL AFTER gateway_order_id"],
      ["gateway_bank", "VARCHAR(40) NULL AFTER gateway_transaction_id"],
      ["va_number", "VARCHAR(80) NULL AFTER gateway_bank"],
      ["biller_code", "VARCHAR(40) NULL AFTER va_number"],
      ["qr_code_url", "TEXT NULL AFTER biller_code"],
      ["qr_string", "TEXT NULL AFTER qr_code_url"],
      ["expires_at", "TIMESTAMP NULL AFTER qr_string"],
      ["paid_at", "TIMESTAMP NULL AFTER expires_at"],
      ["gateway_raw_status", "VARCHAR(40) NULL AFTER paid_at"],
    ];

    for (const [colName, def] of additions) {
      if (!colNames.has(colName)) {
        await conn.query(`ALTER TABLE payments ADD COLUMN ${colName} ${def}`);
        console.log(`Kolom ${colName} ditambahkan.`);
      }
    }

    // Add unique index on gateway_order_id if missing
    const [indexes] = await conn.query("SHOW INDEX FROM payments WHERE Key_name = 'uk_payments_gateway_order_id'");
    if (indexes.length === 0) {
      await conn.query("ALTER TABLE payments ADD UNIQUE INDEX uk_payments_gateway_order_id (gateway_order_id)");
      console.log("Unique index uk_payments_gateway_order_id ditambahkan.");
    }

    console.log("Migrasi payment gateway selesai (seluruh data lama tetap utuh).");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan migrasi payment gateway:", err.message);
  process.exit(1);
});
