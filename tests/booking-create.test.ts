import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { addDaysToVnDate, getTodayVnDate } from "../server/lib/time.js";
import { setupTestDatabase, type TestDbContext } from "./helpers/testDb.js";

async function loginAs(
  app: ReturnType<typeof createApp>,
  email: string,
  password: string,
): Promise<string> {
  const res = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  expect(res.status).toBe(200);
  return (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

describe("Booking Creation, Validation, Concurrency & My Bookings API", () => {
  let ctx: TestDbContext;
  let app: ReturnType<typeof createApp>;
  let sv1Cookie: string;
  let sv2Cookie: string;
  const tomorrow = addDaysToVnDate(getTodayVnDate(), 1);
  const dayAfter = addDaysToVnDate(getTodayVnDate(), 2);
  const yesterday = addDaysToVnDate(getTodayVnDate(), -1);
  const day15 = addDaysToVnDate(getTodayVnDate(), 15);

  beforeAll(async () => {
    ctx = await setupTestDatabase();
    app = createApp();
    sv1Cookie = await loginAs(app, "sv1@roombook.edu.vn", ctx.passwords.student);
    sv2Cookie = await loginAs(app, "sv2@roombook.edu.vn", ctx.passwords.student);
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.cleanup();
    }
  });

  it("AC-03 + RF#5: requires auth (401), creates valid booking bound to session user (ignoring client userId)", async () => {
    const unauth = await app.request("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        roomId: "a",
        date: tomorrow,
        startTime: "09:00",
        endTime: "10:00",
        title: "Chưa login",
      }),
    });
    expect(unauth.status).toBe(401);

    const res = await app.request("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sv1Cookie },
      body: JSON.stringify({
        roomId: "a",
        date: tomorrow,
        startTime: "09:00",
        endTime: "10:00",
        title: "Học nhóm React",
        purpose: "Chuẩn bị demo",
        userId: ctx.users.sv2Id,
      }),
    });
    expect(res.status).toBe(201);
    const data = (await res.json()) as {
      booking: { id: string; roomId: string; status: string; isOwner: boolean };
    };
    expect(data.booking.status).toBe("active");
    expect(data.booking.isOwner).toBe(true);

    const dbRow = await ctx.pool.query<{ user_id: string; status: string }>(
      "SELECT user_id, status FROM bookings WHERE id = $1",
      [data.booking.id],
    );
    expect(dbRow.rows[0]).toEqual({ user_id: ctx.users.sv1Id, status: "active" });
  });

  it("AC-06 + AC-07: rejects partial overlap (09:30–10:30) and enclosing overlap (08:30–10:30) with 409 without DB changes", async () => {
    const before = await ctx.pool.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM bookings",
    );

    const partial = await app.request("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sv2Cookie },
      body: JSON.stringify({
        roomId: "a",
        date: tomorrow,
        startTime: "09:30",
        endTime: "10:30",
        title: "Trùng một phần",
      }),
    });
    expect(partial.status).toBe(409);

    const enclosing = await app.request("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sv2Cookie },
      body: JSON.stringify({
        roomId: "a",
        date: tomorrow,
        startTime: "08:30",
        endTime: "10:30",
        title: "Trùng bao chứa",
      }),
    });
    expect(enclosing.status).toBe(409);

    const after = await ctx.pool.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM bookings",
    );
    expect(after.rows[0].count).toBe(before.rows[0].count);
  });

  it("AC-08 + AC-09: allows adjacent booking (10:00–11:00) on same room and same time on different room", async () => {
    const adjacent = await app.request("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sv2Cookie },
      body: JSON.stringify({
        roomId: "a",
        date: tomorrow,
        startTime: "10:00",
        endTime: "11:00",
        title: "Liền kề hợp lệ",
      }),
    });
    expect(adjacent.status).toBe(201);

    const otherRoom = await app.request("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sv2Cookie },
      body: JSON.stringify({
        roomId: "b",
        date: tomorrow,
        startTime: "09:00",
        endTime: "10:00",
        title: "Khác phòng cùng giờ",
      }),
    });
    expect(otherRoom.status).toBe(201);
  });

  it("AC-10: rejects invalid inputs (order, 15m step, outside 07:00-21:00, >3h, past, >14d, short title) with 400 and unknown room with 404", async () => {
    const before = await ctx.pool.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM bookings",
    );

    const badCases = [
      { roomId: "a", date: tomorrow, startTime: "11:00", endTime: "10:00", title: "Ngược giờ" },
      { roomId: "a", date: tomorrow, startTime: "11:15", endTime: "12:15", title: "Sai bước 15p" },
      { roomId: "a", date: tomorrow, startTime: "06:30", endTime: "07:30", title: "Trước 07:00" },
      { roomId: "a", date: tomorrow, startTime: "20:30", endTime: "21:30", title: "Sau 21:00" },
      { roomId: "a", date: tomorrow, startTime: "13:00", endTime: "16:30", title: "Quá 3 giờ" },
      { roomId: "a", date: yesterday, startTime: "09:00", endTime: "10:00", title: "Ngày quá khứ" },
      { roomId: "a", date: day15, startTime: "09:00", endTime: "10:00", title: "Quá 14 ngày" },
      { roomId: "a", date: tomorrow, startTime: "13:00", endTime: "14:00", title: "ab" },
    ];

    for (const payload of badCases) {
      const res = await app.request("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: sv1Cookie },
        body: JSON.stringify(payload),
      });
      expect(res.status, `Expected 400 for ${JSON.stringify(payload)}`).toBe(400);
    }

    const unknownRoom = await app.request("/api/bookings", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sv1Cookie },
      body: JSON.stringify({
        roomId: "unknown",
        date: tomorrow,
        startTime: "13:00",
        endTime: "14:00",
        title: "Phòng không có",
      }),
    });
    expect(unknownRoom.status).toBe(404);

    const after = await ctx.pool.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM bookings",
    );
    expect(after.rows[0].count).toBe(before.rows[0].count);
  });

  it("AC-15: handles concurrent Promise.all bookings on the same room/time with exactly one 201 and one 409", async () => {
    const [r1, r2] = await Promise.all([
      app.request("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: sv1Cookie },
        body: JSON.stringify({
          roomId: "c",
          date: tomorrow,
          startTime: "14:00",
          endTime: "15:00",
          title: "Đặt song song SV1",
        }),
      }),
      app.request("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: sv2Cookie },
        body: JSON.stringify({
          roomId: "c",
          date: tomorrow,
          startTime: "14:00",
          endTime: "15:00",
          title: "Đặt song song SV2",
        }),
      }),
    ]);

    expect([r1.status, r2.status].sort()).toEqual([201, 409]);

    const rows = await ctx.pool.query<{ id: string }>(
      `SELECT id FROM bookings
       WHERE room_id = 'c' AND status = 'active'
         AND start_time = $1`,
      [`${tomorrow}T14:00:00+07:00`],
    );
    expect(rows.rows).toHaveLength(1);
  });

  it("AC-11 + concurrent cap: enforces max 3 upcoming active bookings for a student even under parallel requests", async () => {
    // Register a fresh student to test clean 0 -> 3 cap deterministically
    const reg = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "captest@roombook.edu.vn",
        name: "Cap Student",
        password: "Password123",
      }),
    });
    expect(reg.status).toBe(201);
    const cookie = (reg.headers.get("set-cookie") ?? "").split(";")[0] ?? "";

    // Book 2 slots sequentially
    for (const [startTime, endTime] of [
      ["08:00", "09:00"],
      ["09:00", "10:00"],
    ]) {
      const r = await app.request("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          roomId: "c",
          date: dayAfter,
          startTime,
          endTime,
          title: `Cap ${startTime}`,
        }),
      });
      expect(r.status).toBe(201);
    }

    // Fire 2 parallel bookings at threshold 2 -> 3 (different times!)
    const [p1, p2] = await Promise.all([
      app.request("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          roomId: "c",
          date: dayAfter,
          startTime: "10:00",
          endTime: "11:00",
          title: "Cap song song A",
        }),
      }),
      app.request("/api/bookings", {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({
          roomId: "c",
          date: dayAfter,
          startTime: "11:00",
          endTime: "12:00",
          title: "Cap song song B",
        }),
      }),
    ]);
    expect([p1.status, p2.status].sort()).toEqual([201, 409]);

    const meUpcoming = await app.request("/api/bookings/me?scope=upcoming", {
      headers: { cookie },
    });
    expect(meUpcoming.status).toBe(200);
    const meData = (await meUpcoming.json()) as { bookings: unknown[] };
    expect(meData.bookings).toHaveLength(3);
  });
});
