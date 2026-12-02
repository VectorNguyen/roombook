import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { createPool } from "../server/db/pool.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_PATH = path.resolve(
  __dirname,
  "../supabase/migrations/0001_init_roombook.sql",
);

export async function runMigration(pool: Pool, schema?: string): Promise<void> {
  const sql = await readFile(MIGRATION_PATH, "utf8");
  const client = await pool.connect();
  try {
    if (schema) {
      await client.query(`SET search_path TO "${schema}", extensions, public`);
    }
    await client.query(sql);
  } finally {
    client.release();
  }
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  const pool = createPool(url);
  runMigration(pool)
    .then(() => {
      console.log("Migration 0001_init_roombook.sql applied successfully.");
    })
    .catch((err) => {
      console.error("Migration failed:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}
