import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { createPool } from "../server/db/pool.ts";
import { hashPassword } from "../server/lib/crypto.ts";

export interface SeedPasswords {
  student: string;
  admin: string;
}

export interface SeedResult {
  sv1Id: string;
  sv2Id: string;
  adminId: string;
}

const SEED_ROOMS = [
  { id: "a", name: "Phòng A", capacity: 6, location: "Tầng 2", colorToken: "mint" },
  { id: "b", name: "Phòng B", capacity: 10, location: "Tầng 2", colorToken: "blue" },
  { id: "c", name: "Phòng C", capacity: 4, location: "Tầng 3", colorToken: "sand" },
];

export async function seedDatabase(
  pool: Pool,
  passwords: SeedPasswords,
): Promise<SeedResult> {
  for (const r of SEED_ROOMS) {
    await pool.query(
      `INSERT INTO rooms (id, name, capacity, location, color_token, is_active)
       VALUES ($1, $2, $3, $4, $5, TRUE)
       ON CONFLICT (id) DO UPDATE
       SET name = EXCLUDED.name,
           capacity = EXCLUDED.capacity,
           location = EXCLUDED.location,
           color_token = EXCLUDED.color_token,
           is_active = TRUE`,
      [r.id, r.name, r.capacity, r.location, r.colorToken],
    );
  }

  const studentHash = await hashPassword(passwords.student);
  const adminHash = await hashPassword(passwords.admin);

  const seedUsers = [
    { email: "sv1@roombook.edu.vn", name: "Nguyễn Minh An (SV1)", role: "student", hash: studentHash },
    { email: "sv2@roombook.edu.vn", name: "Trần Thảo Vy (SV2)", role: "student", hash: studentHash },
    { email: "admin@roombook.edu.vn", name: "Quản trị RoomBook", role: "admin", hash: adminHash },
  ];

  const ids: Record<string, string> = {};
  for (const u of seedUsers) {
    const res = await pool.query<{ id: string }>(
      `INSERT INTO users (email, name, password_hash, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE
       SET name = EXCLUDED.name,
           password_hash = EXCLUDED.password_hash,
           role = EXCLUDED.role
       RETURNING id`,
      [u.email, u.name, u.hash, u.role],
    );
    ids[u.email] = res.rows[0].id;
  }

  return {
    sv1Id: ids["sv1@roombook.edu.vn"],
    sv2Id: ids["sv2@roombook.edu.vn"],
    adminId: ids["admin@roombook.edu.vn"],
  };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const url = process.env.DATABASE_URL;
  const student = process.env.SEED_STUDENT_PASSWORD ?? "RoomBook@2026";
  const admin = process.env.SEED_ADMIN_PASSWORD ?? "AdminBook@2026";
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  const pool = createPool(url);
  seedDatabase(pool, { student, admin })
    .then((res) => {
      console.log("Seeded 3 rooms and 3 users successfully:", res);
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}
