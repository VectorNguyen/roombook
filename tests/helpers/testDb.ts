import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import type { Pool } from "pg";
import { runMigration } from "../../scripts/migrate.ts";
import { createPool, setPoolForTesting } from "../../server/db/pool.ts";
import { seedDatabase, type SeedResult } from "../../supabase/seed.ts";

export interface TestDbContext {
  pool: Pool;
  schema: string;
  users: SeedResult;
  passwords: { student: string; admin: string };
  cleanup: () => Promise<void>;
}

function loadEnvIfPresent(): void {
  const envPath = path.resolve(process.cwd(), ".env");
  if (existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
}

export async function setupTestDatabase(): Promise<TestDbContext> {
  loadEnvIfPresent();
  const connectionString =
    process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("TEST_DATABASE_URL or DATABASE_URL is required for tests");
  }

  const schema = `test_run_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const adminPool = createPool(connectionString);
  await adminPool.query(`CREATE SCHEMA "${schema}"`);

  const pool = createPool(connectionString, schema);
  const passwords = {
    student: process.env.SEED_STUDENT_PASSWORD ?? "RoomBook@2026",
    admin: process.env.SEED_ADMIN_PASSWORD ?? "AdminBook@2026",
  };

  try {
    await runMigration(pool, schema);
    const users = await seedDatabase(pool, passwords);
    setPoolForTesting(pool);

    return {
      pool,
      schema,
      users,
      passwords,
      cleanup: async () => {
        setPoolForTesting(null);
        await pool.end();
        await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
        await adminPool.end();
      },
    };
  } catch (err) {
    setPoolForTesting(null);
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
    throw err;
  }
}
