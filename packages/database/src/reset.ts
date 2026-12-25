/** Drops and recreates ONLY the configured medical database. Refuses to run in production. */
import mysql from "mysql2/promise";
import { closeDb, connectionExtras, databaseUrl } from "./index";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DB_RESET !== "yes") throw new Error("Refusing to reset a production database");
  const url = new URL(databaseUrl());
  const dbName = url.pathname.replace(/^\//, "");
  if (!/^[a-z0-9_]+$/i.test(dbName)) throw new Error("Unexpected database name");
  const c = await mysql.createConnection({ host: url.hostname, port: Number(url.port || 3306), user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), ...connectionExtras() });
  await c.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
  await c.query(`CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await c.end();
  console.log(`Database ${dbName} recreated`);
}
// Importing ./index opens the shared pool, whose idle timer would keep this process running.
main().then(closeDb).catch((e) => {
  console.error(e);
  process.exit(1);
});
