/** Creates a fresh `medical_test` database (migrate + seed) so integration tests never touch dev data. */
import { execSync } from "node:child_process";

export default function setup() {
  if (process.env.SKIP_DB_SETUP === "1") return;
  const url = process.env.TEST_DATABASE_URL ?? "mysql://root:root@127.0.0.1:3307/medical_test";
  if (!/medical_test/.test(url)) throw new Error("Integration tests must use a *_test database");
  const env = { ...process.env, DATABASE_URL: url, SEED_FORCE: "1", NODE_ENV: "test" };
  execSync("npx tsx packages/database/src/reset.ts && npx tsx packages/database/src/migrate.ts && npx tsx packages/database/src/seed.ts && npx tsx packages/database/src/patch.ts", { stdio: "inherit", env });
}
