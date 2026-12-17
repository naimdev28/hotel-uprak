import mysql from "mysql2/promise";

const globalForDb = globalThis as unknown as {
  hotelPool?: mysql.Pool;
};

function shouldUseSsl(host: string, url?: URL): boolean {
  if (process.env.DB_SSL === "false") return false;
  if (process.env.DB_SSL === "true") return true;
  if (url?.searchParams.get("ssl") || url?.searchParams.get("sslmode")) {
    return url.searchParams.get("ssl") !== "false" && url.searchParams.get("sslmode") !== "disable";
  }
  return host.endsWith(".tidbcloud.com");
}

function getPoolOptions(): mysql.PoolOptions {
  const connectionUrl =
    process.env.DATABASE_URL ||
    process.env.TIDB_URL ||
    process.env.MYSQL_PUBLIC_URL ||
    process.env.MYSQL_URL;

  const baseOptions: mysql.PoolOptions = {
    waitForConnections: true,
    connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
    queueLimit: 0,
    dateStrings: true,
    connectTimeout: 15000,
    enableKeepAlive: true,
  };

  if (connectionUrl) {
    const parsed = new URL(connectionUrl);
    const host = parsed.hostname;
    const ssl = shouldUseSsl(host, parsed)
      ? { minVersion: "TLSv1.2" as const, rejectUnauthorized: true }
      : undefined;

    return {
      ...baseOptions,
      host,
      port: Number(parsed.port || 3306),
      user: decodeURIComponent(parsed.username),
      password: decodeURIComponent(parsed.password),
      database: parsed.pathname.replace(/^\//, "") || "test",
      ...(ssl ? { ssl } : {}),
    };
  }

  const host = process.env.DB_HOST || process.env.MYSQLHOST || "127.0.0.1";
  const ssl = shouldUseSsl(host)
    ? { minVersion: "TLSv1.2" as const, rejectUnauthorized: true }
    : undefined;

  return {
    ...baseOptions,
    host,
    port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
    user: process.env.DB_USER || process.env.MYSQLUSER || "root",
    password: process.env.DB_PASSWORD || process.env.MYSQLPASSWORD || "",
    database: process.env.DB_NAME || process.env.MYSQLDATABASE || "hotel_uprak",
    ...(ssl ? { ssl } : {}),
  };
}

export function getPool(): mysql.Pool {
  if (!globalForDb.hotelPool) {
    globalForDb.hotelPool = mysql.createPool(getPoolOptions());
  }
  return globalForDb.hotelPool;
}

export async function query<T = unknown>(
  sql: string,
  params?: (string | number | boolean | null)[]
): Promise<T[]> {
  const pool = getPool();
  const [rows] = await pool.execute(sql, params);
  return rows as T[];
}
