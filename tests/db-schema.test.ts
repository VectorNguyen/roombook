import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDatabase } from "../supabase/seed.ts";
import { setupTestDatabase, type TestDbContext } from "./helpers/testDb.ts";

describe("Supabase PostgreSQL schema, RLS, seed, and exclusion constraints", () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await setupTestDatabase();
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.cleanup();
    }
  });

  it("creates users, sessions, rooms, bookings with RLS enabled on all four tables", async () => {
    const res = await ctx.pool.query<{ relname: string; relrowsecurity: boolean }>(
      `SELECT c.relname, c.relrowsecurity
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = $1
         AND c.relname IN ('users', 'sessions', 'rooms', 'bookings')
       ORDER BY c.relname`,
      [ctx.schema],
    );

    expect(res.rows).toEqual([
      { relname: "bookings", relrowsecurity: true },
      { relname: "rooms", relrowsecurity: true },
      { relname: "sessions", relrowsecurity: true },
      { relname: "users", relrowsecurity: true },
    ]);
  });

  it("seeds 3 rooms and 3 users idempotently across repeated runs", async () => {
    await seedDatabase(ctx.pool, {
      student: "RoomBook@2026",
      admin: "AdminBook@2026",
    });

    const rooms = await ctx.pool.query<{ id: string }>(
      "SELECT id FROM rooms ORDER BY id",
    );
    const users = await ctx.pool.query<{ email: string; role: string }>(
      "SELECT email, role FROM users ORDER BY email",
    );

    expect(rooms.rows.map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(users.rows).toEqual([
      { email: "admin@roombook.edu.vn", role: "admin" },
      { email: "sv1@roombook.edu.vn", role: "student" },
      { email: "sv2@roombook.edu.vn", role: "student" },
    ]);
  });

  it("rejects overlapping active bookings on the same room with Postgres 23P01", async () => {
    await ctx.pool.query(
      `INSERT INTO bookings (room_id, user_id, title, purpose, start_time, end_time, status)
       VALUES ('a', $1, 'Học nhóm React', '', '2026-12-10T09:00:00+07:00', '2026-12-10T10:00:00+07:00', 'active')`,
      [ctx.users.sv1Id],
    );

    await expect(
      ctx.pool.query(
        `INSERT INTO bookings (room_id, user_id, title, purpose, start_time, end_time, status)
         VALUES ('a', $1, 'Trùng nửa giờ', '', '2026-12-10T09:30:00+07:00', '2026-12-10T10:30:00+07:00', 'active')`,
        [ctx.users.sv2Id],
      ),
    ).rejects.toMatchObject({ code: "23P01" });
  });

  it("allows adjacent active bookings and rejects revoked booking missing revoke_reason (23514)", async () => {
    const adjacent = await ctx.pool.query<{ id: string }>(
      `INSERT INTO bookings (room_id, user_id, title, purpose, start_time, end_time, status)
       VALUES ('a', $1, 'Liền kề hợp lệ', '', '2026-12-10T10:00:00+07:00', '2026-12-10T11:00:00+07:00', 'active')
       RETURNING id`,
      [ctx.users.sv2Id],
    );
    expect(adjacent.rows).toHaveLength(1);

    await expect(
      ctx.pool.query(
        `INSERT INTO bookings (room_id, user_id, title, purpose, start_time, end_time, status)
         VALUES ('b', $1, 'Thiếu lý do thu hồi', '', '2026-12-10T09:00:00+07:00', '2026-12-10T10:00:00+07:00', 'revoked')`,
        [ctx.users.sv1Id],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
