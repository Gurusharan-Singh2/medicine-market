/** Applies SQL migrations in ./migrations (drizzle-kit generated + hand-written spatial/extra SQL). */
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import path from "node:path";
import { closeDb, connectionExtras, databaseUrl } from "./index";

/**
 * Migrations 0003 and 0004 were first published without an entry in the journal, so some databases got them by hand.
 * MySQL cannot create an index "if not exists": when the indexes are already there, record both migrations as done.
 */
async function markManualIndexes(conn: mysql.Connection) {
  const journal = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations", "meta", "_journal.json"), "utf8")) as { entries: { tag: string; when: number }[] };
  const when = (tag: string) => journal.entries.find((e) => e.tag === tag)!.when;
  const [found] = await conn.query<mysql.RowDataPacket[]>("SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND index_name = 'coupons_active_valid_idx' LIMIT 1");
  if (!found.length) return;
  const [last] = await conn.query<mysql.RowDataPacket[]>("SELECT MAX(created_at) AS at FROM `__drizzle_migrations`");
  const at = Number(last[0]?.at ?? 0);
  if (at >= when("0002_order_donation_small_cart") && at < when("0004_catalogue_indexes")) await conn.query("INSERT INTO `__drizzle_migrations` (hash, created_at) VALUES ('applied-by-hand', ?)", [when("0004_catalogue_indexes")]);
}

async function main() {
  const url = new URL(databaseUrl());
  const dbName = url.pathname.replace(/^\//, "");
  // Create the database if it does not exist (safe for the shared local MySQL server).
  // Wait for MySQL (up to ~90 s) — it may still be starting when Docker Compose launches this job.
  let admin: mysql.Connection | null = null;
  for (let attempt = 1; !admin; attempt++) {
    try {
      admin = await mysql.createConnection({ host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), ...connectionExtras() });
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      // Only retry while the server is unreachable/starting; auth or config errors fail immediately.
      if (!["ECONNREFUSED", "ENOTFOUND", "ETIMEDOUT", "EHOSTUNREACH", "PROTOCOL_CONNECTION_LOST", "ECONNRESET"].includes(code)) throw e;
      if (attempt >= 30) {
        console.error(`Cannot reach MySQL at ${url.hostname}:${url.port}. Is the mysql80 container running? (cd .. && docker compose up -d mysql)`);
        throw e;
      }
      console.log(`Waiting for MySQL at ${url.hostname}:${url.port}… (${attempt}/30)`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  await admin.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.end();

  const conn = await mysql.createConnection({ uri: databaseUrl(), multipleStatements: true, ...connectionExtras() });
  const { drizzle } = await import("drizzle-orm/mysql2");
  const here = path.dirname(fileURLToPath(import.meta.url));
  await markManualIndexes(conn);
  await migrate(drizzle(conn), { migrationsFolder: path.join(here, "..", "migrations") });
  await conn.end();
  console.log(`Migrations applied to ${dbName}`);
}

// Importing ./index opens the shared pool, whose idle timer would keep this process running.
main().then(closeDb).catch((e) => {
  console.error(e);
  process.exit(1);
});
