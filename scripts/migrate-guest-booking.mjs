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
  console.log(`Menjalankan migrasi kolom tamu (guest_email, guest_count) ke ${cfg.host}:${cfg.port}/${cfg.database}...`);
  const conn = await mysql.createConnection(cfg);

  try {
    const [cols] = await conn.query("SHOW COLUMNS FROM reservations");
    const colNames = new Set(cols.map((c) => c.Field));

    if (!colNames.has("guest_email")) {
      await conn.query(
        "ALTER TABLE reservations ADD COLUMN guest_email VARCHAR(120) NULL AFTER guest_phone"
      );
      console.log("Kolom guest_email ditambahkan.");
    } else {
      console.log("Kolom guest_email sudah ada.");
    }

    if (!colNames.has("guest_count")) {
      await conn.query(
        "ALTER TABLE reservations ADD COLUMN guest_count INT NOT NULL DEFAULT 1 AFTER guest_id_number"
      );
      console.log("Kolom guest_count ditambahkan.");
    } else {
      console.log("Kolom guest_count sudah ada.");
    }

    console.log("Migrasi guest booking selesai (seluruh data lama tetap utuh).");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan migrasi:", err.message);
  process.exit(1);
});
