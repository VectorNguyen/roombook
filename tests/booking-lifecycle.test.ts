import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.ts";
import { addDaysToVnDate, getTodayVnDate } from "../server/lib/time.ts";
import { setupTestDatabase, type TestDbContext } from "./helpers/testDb.ts";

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

async function createBooking(
  app: ReturnType<typeof createApp>,
  cookie: string,
  payload: Record<string, unknown>,
): Promise<string> {
  const res = await app.request("/api/bookings", {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(payload),
  });
  expect(res.status).toBe(201);
  const data = (await res.json()) as { booking: { id: string } };
  return data.booking.id;
}

describe("Booking Lifecycle: Ownership Cancel, Admin Revoke & Race Safety", () => {
  let ctx: TestDbContext;
  let app: ReturnType<typeof createApp>;
  let sv1Cookie: string;
  let sv2Cookie: string;
  let adminCookie: string;
  const tomorrow = addDaysToVnDate(getTodayVnDate(), 1);
  const dayAfter = addDaysToVnDate(getTodayVnDate(), 2);

  beforeAll(async () => {
    ctx = await setupTestDatabase();
    app = createApp();
    sv1Cookie = await loginAs(app, "sv1@roombook.edu.vn", ctx.passwords.student);
    sv2Cookie = await loginAs(app, "sv2@roombook.edu.vn", ctx.passwords.student);
    adminCookie = await loginAs(app, "admin@roombook.edu.vn", ctx.passwords.admin);
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.cleanup();
    }
  });

  it("AC-12 + AC-13 + AC-14: blocks non-owner cancel (403), allows owner cancel (200), keeps soft-state history, and allows immediate rebooking", async () => {
    const bookingId = await createBooking(app, sv1Cookie, {
      roomId: "a",
      date: tomorrow,
      startTime: "09:00",
      endTime: "10:00",
      title: "Lịch SV1 hủy",
    });

    // Non-owner sv2 tries to cancel sv1's booking -> 403, DB untouched
    const forbidden = await app.request(`/api/bookings/${bookingId}/cancel`, {
      method: "POST",
      headers: { cookie: sv2Cookie },
    });
    expect(forbidden.status).toBe(403);
    const afterForbidden = await ctx.pool.query<{
      status: string;
      cancelled_at: Date | null;
    }>("SELECT status, cancelled_at FROM bookings WHERE id = $1", [bookingId]);
    expect(afterForbidden.rows[0]).toEqual({
      status: "active",
      cancelled_at: null,
    });

    // Owner sv1 cancels -> 200
    const cancelRes = await app.request(`/api/bookings/${bookingId}/cancel`, {
      method: "POST",
      headers: { cookie: sv1Cookie },
    });
    expect(cancelRes.status).toBe(200);
    const afterCancel = await ctx.pool.query<{
      status: string;
      cancelled_at: Date | null;
    }>("SELECT status, cancelled_at FROM bookings WHERE id = $1", [bookingId]);
    expect(afterCancel.rows[0].status).toBe("cancelled");
    expect(afterCancel.rows[0].cancelled_at).not.toBeNull();

    // Re-cancelling returns 409
    const cancelAgain = await app.request(`/api/bookings/${bookingId}/cancel`, {
      method: "POST",
      headers: { cookie: sv1Cookie },
    });
    expect(cancelAgain.status).toBe(409);

    // Slot is immediately rebookable by sv2
    const rebookId = await createBooking(app, sv2Cookie, {
      roomId: "a",
      date: tomorrow,
      startTime: "09:00",
      endTime: "10:00",
      title: "SV2 đặt lại sau hủy",
    });
    expect(rebookId).not.toBe(bookingId);
  });

  it("AC-16 + AC-17: blocks student revoke (403) and short reason (400), allows admin revoke with reason, exposes reason in /me history, and frees slot", async () => {
    const bookingId = await createBooking(app, sv1Cookie, {
      roomId: "b",
      date: tomorrow,
      startTime: "13:00",
      endTime: "14:00",
      title: "Lịch bị thu hồi",
    });

    // Student tries to call admin endpoints -> 403
    const studentAdminList = await app.request("/api/admin/bookings", {
      headers: { cookie: sv1Cookie },
    });
    expect(studentAdminList.status).toBe(403);

    const studentRevoke = await app.request(`/api/bookings/${bookingId}/revoke`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: sv1Cookie },
      body: JSON.stringify({ reason: "Sinh viên tự thu hồi không hợp lệ" }),
    });
    expect(studentRevoke.status).toBe(403);

    // Admin tries with missing/too-short reason -> 400, DB untouched
    const shortReason = await app.request(`/api/bookings/${bookingId}/revoke`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ reason: "  abc " }),
    });
    expect(shortReason.status).toBe(400);

    // Admin revokes with valid reason -> 200
    const revokeRes = await app.request(`/api/bookings/${bookingId}/revoke`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ reason: "Bảo trì máy chiếu đột xuất" }),
    });
    expect(revokeRes.status).toBe(200);

    // SV1 sees revoke reason in /me?scope=history
    const historyRes = await app.request("/api/bookings/me?scope=history", {
      headers: { cookie: sv1Cookie },
    });
    expect(historyRes.status).toBe(200);
    const historyData = (await historyRes.json()) as {
      bookings: Array<{
        id: string;
        status: string;
        revokeReason: string | null;
        revokedByName: string | null;
      }>;
    };
    const revokedItem = historyData.bookings.find((b) => b.id === bookingId);
    expect(revokedItem).toMatchObject({
      status: "revoked",
      revokeReason: "Bảo trì máy chiếu đột xuất",
      revokedByName: "Quản trị RoomBook",
    });

    // Admin list shows ownerEmail & revoke info
    const adminList = await app.request(
      `/api/admin/bookings?date=${tomorrow}&status=revoked`,
      { headers: { cookie: adminCookie } },
    );
    expect(adminList.status).toBe(200);
    const adminData = (await adminList.json()) as {
      bookings: Array<{ id: string; ownerEmail: string; revokeReason: string }>;
    };
    expect(adminData.bookings.find((b) => b.id === bookingId)).toMatchObject({
      ownerEmail: "sv1@roombook.edu.vn",
      revokeReason: "Bảo trì máy chiếu đột xuất",
    });

    // Slot is immediately rebookable
    const rebookId = await createBooking(app, sv2Cookie, {
      roomId: "b",
      date: tomorrow,
      startTime: "13:00",
      endTime: "14:00",
      title: "Đặt lại sau thu hồi",
    });
    expect(rebookId).not.toBe(bookingId);
  });

  it("RF#2: rejects malformed UUID on cancel and revoke with 400 INVALID_BOOKING_ID", async () => {
    const badCancel = await app.request("/api/bookings/not-a-uuid/cancel", {
      method: "POST",
      headers: { cookie: sv1Cookie },
    });
    expect(badCancel.status).toBe(400);
    expect(((await badCancel.json()) as { error: { code: string } }).error.code).toBe(
      "INVALID_BOOKING_ID",
    );

    const badRevoke = await app.request("/api/bookings/not-a-uuid/revoke", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: adminCookie },
      body: JSON.stringify({ reason: "Lý do hợp lệ đủ dài" }),
    });
    expect(badRevoke.status).toBe(400);
    expect(((await badRevoke.json()) as { error: { code: string } }).error.code).toBe(
      "INVALID_BOOKING_ID",
    );
  });

  it("RF#3: handles concurrent cancel (sv1) vs revoke (admin) on same booking with exactly one 200 and one 409", async () => {
    const bookingId = await createBooking(app, sv1Cookie, {
      roomId: "c",
      date: dayAfter,
      startTime: "15:00",
      endTime: "16:00",
      title: "Race cancel vs revoke",
    });

    const [cancelRes, revokeRes] = await Promise.all([
      app.request(`/api/bookings/${bookingId}/cancel`, {
        method: "POST",
        headers: { cookie: sv1Cookie },
      }),
      app.request(`/api/bookings/${bookingId}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/json", cookie: adminCookie },
        body: JSON.stringify({ reason: "Thu hồi khẩn cấp cùng lúc" }),
      }),
    ]);

    expect([cancelRes.status, revokeRes.status].sort()).toEqual([200, 409]);

    const row = await ctx.pool.query<{
      status: string;
      cancelled_at: Date | null;
      revoked_at: Date | null;
      revoke_reason: string | null;
    }>(
      "SELECT status, cancelled_at, revoked_at, revoke_reason FROM bookings WHERE id = $1",
      [bookingId],
    );
    const finalRow = row.rows[0];
    if (finalRow.status === "cancelled") {
      expect(finalRow.cancelled_at).not.toBeNull();
      expect(finalRow.revoked_at).toBeNull();
      expect(finalRow.revoke_reason).toBeNull();
    } else {
      expect(finalRow.status).toBe("revoked");
      expect(finalRow.cancelled_at).toBeNull();
      expect(finalRow.revoked_at).not.toBeNull();
      expect(finalRow.revoke_reason).toBe("Thu hồi khẩn cấp cùng lúc");
    }
  });
});
