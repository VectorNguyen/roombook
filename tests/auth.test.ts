import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { setupTestDatabase, type TestDbContext } from "./helpers/testDb.js";

function extractCookieHeader(res: Response): string {
  const setCookie = res.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0] ?? "";
}

describe("Auth & Session Revocation API (/api/auth/*)", () => {
  let ctx: TestDbContext;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    ctx = await setupTestDatabase();
    app = createApp();
  });

  afterAll(async () => {
    if (ctx) {
      await ctx.cleanup();
    }
  });

  it("AC-01 + RF#1 + RF#5: registers student with normalized email, ignores client role, sets HttpOnly cookie, and rejects case-insensitive duplicates", async () => {
    const res = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "  NewUser@RoomBook.edu.vn ",
        name: "Nguyễn Minh",
        password: "Password123",
        role: "admin",
      }),
    });

    expect(res.status).toBe(201);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("rb_session=");
    expect(setCookie.toLowerCase()).toContain("httponly");

    const data = (await res.json()) as {
      user: { id: string; email: string; name: string; role: string };
    };
    expect(data.user.email).toBe("newuser@roombook.edu.vn");
    expect(data.user.role).toBe("student");

    const dup = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "newuser@roombook.edu.vn",
        name: "Trùng Email",
        password: "Password123",
      }),
    });
    expect(dup.status).toBe(409);
    const dupBody = (await dup.json()) as { error: { code: string } };
    expect(dupBody.error.code).toBe("EMAIL_EXISTS");
  });

  it("rejects short password or invalid email with 400 without mutating DB", async () => {
    const before = await ctx.pool.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM users",
    );

    const badPass = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "short@roombook.edu.vn",
        name: "Short",
        password: "123",
      }),
    });
    expect(badPass.status).toBe(400);

    const badEmail = await app.request("/api/auth/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "not-an-email",
        name: "Bad Email",
        password: "Password123",
      }),
    });
    expect(badEmail.status).toBe(400);

    const after = await ctx.pool.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM users",
    );
    expect(after.rows[0].count).toBe(before.rows[0].count);
  });

  it("AC-01 + AC-02: logs in case-insensitively, verifies /me, revokes session on logout, and rejects reused cookie with 401", async () => {
    const wrongPass = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "sv1@roombook.edu.vn",
        password: "WrongPassword123",
      }),
    });
    expect(wrongPass.status).toBe(401);

    const loginRes = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "  SV1@ROOMBOOK.EDU.VN ",
        password: ctx.passwords.student,
      }),
    });
    expect(loginRes.status).toBe(200);
    const cookie = extractCookieHeader(loginRes);
    expect(cookie).toMatch(/^rb_session=.+/);

    const meRes = await app.request("/api/auth/me", {
      headers: { cookie },
    });
    expect(meRes.status).toBe(200);
    const meData = (await meRes.json()) as {
      user: { id: string; email: string; role: string };
    };
    expect(meData.user.id).toBe(ctx.users.sv1Id);
    expect(meData.user.role).toBe("student");

    const logoutRes = await app.request("/api/auth/logout", {
      method: "POST",
      headers: { cookie },
    });
    expect(logoutRes.status).toBe(200);

    const dbSession = await ctx.pool.query<{ revoked_at: Date | null }>(
      "SELECT revoked_at FROM sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1",
      [ctx.users.sv1Id],
    );
    expect(dbSession.rows[0].revoked_at).not.toBeNull();

    const reusedRes = await app.request("/api/auth/me", {
      headers: { cookie },
    });
    expect(reusedRes.status).toBe(401);
  });

  it("RF#5: rejects forged cookie and expired session cookie with 401", async () => {
    const forged = await app.request("/api/auth/me", {
      headers: { cookie: "rb_session=forged-invalid-token" },
    });
    expect(forged.status).toBe(401);

    const loginRes = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "sv2@roombook.edu.vn",
        password: ctx.passwords.student,
      }),
    });
    const cookie = extractCookieHeader(loginRes);
    await ctx.pool.query(
      "UPDATE sessions SET expires_at = NOW() - INTERVAL '1 minute' WHERE user_id = $1",
      [ctx.users.sv2Id],
    );

    const expiredRes = await app.request("/api/auth/me", {
      headers: { cookie },
    });
    expect(expiredRes.status).toBe(401);
  });
});
