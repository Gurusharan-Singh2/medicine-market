import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

export * from "./schema";
export { schema };

export type DB = MySql2Database<typeof schema>;

const globalForDb = globalThis as unknown as { __medicalPool?: mysql.Pool; __medicalDb?: DB };

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? "mysql://root:root@127.0.0.1:3307/medical";
}

/**
 * Extra mysql2 options from env. MySQL 8 defaults to caching_sha2_password; over a non-TLS connection the
 * client must either use TLS (DB_SSL=true) or explicitly allow fetching the server's RSA key
 * (DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true — acceptable on a local Docker network only, never in production).
 */
export function connectionExtras(): Partial<mysql.ConnectionOptions> {
  const extras: Partial<mysql.ConnectionOptions> = {};
  if (process.env.DB_SSL === "true") extras.ssl = { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false" };
  if (process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === "true") (extras as Record<string, unknown>).allowPublicKeyRetrieval = true;
  return extras;
}

export function getPool(): mysql.Pool {
  if (!globalForDb.__medicalPool) {
    globalForDb.__medicalPool = mysql.createPool({
      uri: databaseUrl(),
      ...connectionExtras(),
      connectionLimit: Number(process.env.DB_POOL_SIZE ?? 10),
      maxIdle: 2,
      idleTimeout: 30000,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      connectTimeout: 10000,
      timezone: "Z",
      decimalNumbers: false, // keep DECIMAL as strings; money helpers convert precisely
      dateStrings: false,
      supportBigNumbers: true,
      bigNumberStrings: false,
    });
  }
  return globalForDb.__medicalPool;
}

/** Shared Drizzle instance (one pool per process; survives Next.js hot reload). */
export const db: DB = globalForDb.__medicalDb ?? (globalForDb.__medicalDb = drizzle(getPool(), { schema, mode: "default" }));

export async function closeDb(): Promise<void> {
  if (globalForDb.__medicalPool) {
    await globalForDb.__medicalPool.end();
    globalForDb.__medicalPool = undefined;
    globalForDb.__medicalDb = undefined;
  }
}
