import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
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

describe("Rooms & Public Schedule API (/api/rooms, /api/bookings)", () => {
  let ctx: TestDbContext;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    ctx = await setupTestDatabase();
    app = createApp();

    // Seed bookings across rooms, statuses, and VN day boundary (07:00+07:00 = 00:00Z)
    await ctx.pool.query(
      `INSERT INTO bookings (room_id, user_id, title, purpose, start_time, end_time, status)
       VALUES
         ('a', $1, 'Sáng sớm biên UTC', 'Học sớm', '2026-12-15T07:00:00+07:00', '2026-12-15T08:00:00+07:00', 'active'),
         ('b', $2, 'Họp nhóm B', 'Sprint', '2026-12-15T10:00:00+07:00', '2026-12-15T11:30:00+07:00', 'active'),
         ('a', $1, 'Lịch đã hủy', '', '2026-12-15T13:00:00+07:00', '2026-12-15T14:00:00+07:00', 'cancelled'),
         ('a', $1, 'Lịch ngày mai', '', '2026-12-16T09:00:00+07:00', '2026-12-16T10:00:00+07:00', 'active')`,
      [ctx.users.sv1Id, ctx.users.sv2Id],
    );
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.cleanup();
    }
  });

  it("AC-04: lists active rooms from Supabase Postgres", async () => {
    const res = await app.request("/api/rooms");
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      rooms: Array<{ id: string; name: string; capacity: number; location: string }>;
    };
    expect(data.rooms.map((r) => [r.id, r.name, r.capacity])).toEqual([
      ["a", "Phòng A", 6],
      ["b", "Phòng B", 10],
      ["c", "Phòng C", 4],
    ]);
  });

  it("AC-05 + RF#4: filters active bookings by VN date and room, excludes cancelled and next-day rows, and hides emails", async () => {
    const allRes = await app.request(
      "/api/bookings?date=2026-12-15&roomId=all",
    );
    expect(allRes.status).toBe(200);
    const allData = (await allRes.json()) as {
      date: string;
      timezone: string;
      bookings: Array<Record<string, unknown>>;
    };
    expect(allData.date).toBe("2026-12-15");
    expect(allData.timezone).toBe("Asia/Ho_Chi_Minh");
    expect(allData.bookings).toHaveLength(2);
    expect(allData.bookings.map((b) => b.title)).toEqual([
      "Sáng sớm biên UTC",
      "Họp nhóm B",
    ]);
    for (const b of allData.bookings) {
      expect(b).not.toHaveProperty("ownerEmail");
      expect(b).not.toHaveProperty("email");
      expect(b.isOwner).toBe(false);
    }

    const roomARes = await app.request(
      "/api/bookings?date=2026-12-15&roomId=a",
    );
    expect(roomARes.status).toBe(200);
    const roomAData = (await roomARes.json()) as {
      bookings: Array<{ roomId: string; startTime: string; endTime: string }>;
    };
    expect(roomAData.bookings).toHaveLength(1);
    expect(roomAData.bookings[0]).toMatchObject({
      roomId: "a",
      startTime: "07:00",
      endTime: "08:00",
    });
  });

  it("marks isOwner accurately when authenticated", async () => {
    const cookie = await loginAs(app, "sv1@roombook.edu.vn", ctx.passwords.student);
    const res = await app.request("/api/bookings?date=2026-12-15&roomId=all", {
      headers: { cookie },
    });
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      bookings: Array<{ title: string; isOwner: boolean }>;
    };
    const byTitle = Object.fromEntries(
      data.bookings.map((b) => [b.title, b.isOwner]),
    );
    expect(byTitle["Sáng sớm biên UTC"]).toBe(true);
    expect(byTitle["Họp nhóm B"]).toBe(false);
  });

  it("RF#4: rejects nonexistent calendar date (2026-02-30) and unknown roomId with 400", async () => {
    const badDate = await app.request("/api/bookings?date=2026-02-30&roomId=all");
    expect(badDate.status).toBe(400);
    const badDateBody = (await badDate.json()) as { error: { code: string } };
    expect(badDateBody.error.code).toBe("INVALID_QUERY");

    const badRoom = await app.request("/api/bookings?date=2026-12-15&roomId=z");
    expect(badRoom.status).toBe(400);
    const badRoomBody = (await badRoom.json()) as { error: { code: string } };
    expect(badRoomBody.error.code).toBe("INVALID_QUERY");
  });
});
