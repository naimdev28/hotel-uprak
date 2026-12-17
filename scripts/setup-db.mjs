import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";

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
    return parsedUrl.searchParams.get("ssl") !== "false" && parsedUrl.searchParams.get("sslmode") !== "disable";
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
      ssl: shouldUseSsl(host, parsed)
        ? { minVersion: "TLSv1.2", rejectUnauthorized: true }
        : undefined,
      fromUrl: true,
    };
  }

  const host = process.env.DB_HOST || process.env.MYSQLHOST || "127.0.0.1";
  return {
    host,
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    user: process.env.DB_USER || process.env.MYSQLUSER || "root",
    password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || "",
    database: process.env.DB_NAME || process.env.MYSQLDATABASE || "hotel_uprak",
    ssl: shouldUseSsl(host)
      ? { minVersion: "TLSv1.2", rejectUnauthorized: true }
      : undefined,
    fromUrl: false,
  };
}

const dbConfig = getDbConfig();
const DB_NAME = dbConfig.database;

async function main() {
  console.log(`Menghubungkan ke MySQL (${dbConfig.host}:${dbConfig.port}/${DB_NAME})...`);
  const conn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    ...(dbConfig.ssl ? { ssl: dbConfig.ssl } : {}),
    multipleStatements: true,
  });

  try {
    const schemaPath = path.resolve(process.cwd(), "database", "schema.sql");
    const schemaSql = fs
      .readFileSync(schemaPath, "utf8")
      .replaceAll("hotel_uprak", DB_NAME);
    await conn.query(schemaSql);
    await conn.query(`USE \`${DB_NAME}\``);
    console.log(`Database '${DB_NAME}' dan tabel berhasil disiapkan.`);

    // Seed hanya 3 akun login awal (Admin, Manajer, Petugas) dengan bcrypt hash
    // Tabel rooms dan reservations dibiarkan kosong agar aplikasi mulai dari nol.
    const [existingUsers] = await conn.query("SELECT COUNT(*) AS cnt FROM users");
    if (existingUsers[0].cnt === 0) {
      const defaultUsers = [
        ["Administrator", "admin", "admin@hotel-uprak.local", "admin123", "admin"],
        ["Manajer", "manajer", "manajer@hotel-uprak.local", "manajer123", "manajer"],
        ["Petugas", "petugas", "petugas@hotel-uprak.local", "petugas123", "petugas"],
      ];

      for (const [name, username, email, plainPassword, role] of defaultUsers) {
        const hash = await bcrypt.hash(plainPassword, 10);
        await conn.query(
          "INSERT INTO users (name, username, email, password_hash, role) VALUES (?, ?, ?, ?, ?)",
          [name, username, email, hash, role]
        );
      }
      console.log("3 akun login awal (admin, manajer, petugas) berhasil dibuat dengan bcrypt hash.");
    } else {
      console.log("Tabel users sudah berisi data, melewati seed users.");
    }

    console.log("Setup database selesai (data kamar dan reservasi kosong).");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("Gagal menjalankan setup database:", err.message);
  process.exit(1);
});
