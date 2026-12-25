/** Applies SQL migrations in ./migrations (drizzle-kit generated + hand-written spatial/extra SQL). */
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { closeDb, connectionExtras, databaseUrl } from "./index";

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
  await migrate(drizzle(conn), { migrationsFolder: path.join(here, "..", "migrations") });
  await conn.end();
  console.log(`Migrations applied to ${dbName}`);
}

// Importing ./index opens the shared pool, whose idle timer would keep this process running.
main().then(closeDb).catch((e) => {
  console.error(e);
  process.exit(1);
});
