import { Hono } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { getPool } from "../db/pool.js";
import {
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";
import {
  requireAuth,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
  type AppVariables,
  type AuthUser,
} from "../middleware/auth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AppError(400, "INVALID_EMAIL", "Email không hợp lệ.");
  }
  const normalized = raw.trim().toLowerCase();
  if (!EMAIL_RE.test(normalized) || normalized.length > 254) {
    throw new AppError(400, "INVALID_EMAIL", "Định dạng email không hợp lệ.");
  }
  return normalized;
}

async function parseJsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new AppError(400, "INVALID_JSON", "Dữ liệu gửi lên không hợp lệ.");
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(400, "INVALID_JSON", "Nội dung JSON không hợp lệ.");
  }
}

async function createSessionForUser(userId: string): Promise<string> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  await getPool().query(
    `INSERT INTO sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 second'))`,
    [userId, tokenHash, SESSION_MAX_AGE_SECONDS],
  );
  return token;
}

function writeSessionCookie(c: Parameters<typeof setCookie>[0], token: string) {
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export function createAuthRoutes(): Hono<{ Variables: AppVariables }> {
  const router = new Hono<{ Variables: AppVariables }>();

  router.post("/register", async (c) => {
    const body = await parseJsonBody(c.req.raw);
    const email = normalizeEmail(body.email);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (name.length < 2 || name.length > 80) {
      throw new AppError(
        400,
        "INVALID_NAME",
        "Họ tên cần có từ 2 đến 80 ký tự.",
      );
    }
    if (password.length < 8 || password.length > 128) {
      throw new AppError(
        400,
        "INVALID_PASSWORD",
        "Mật khẩu cần có từ 8 đến 128 ký tự.",
      );
    }

    const passwordHash = await hashPassword(password);
    let user: AuthUser;
    try {
      const inserted = await getPool().query<AuthUser>(
        `INSERT INTO users (email, name, password_hash, role)
         VALUES ($1, $2, $3, 'student')
         RETURNING id, email, name, role`,
        [email, name, passwordHash],
      );
      user = inserted.rows[0];
    } catch (err) {
      const pgErr = err as { code?: string };
      if (pgErr?.code === "23505") {
        throw new AppError(
          409,
          "EMAIL_EXISTS",
          "Email này đã được đăng ký tài khoản.",
        );
      }
      throw err;
    }

    const token = await createSessionForUser(user.id);
    writeSessionCookie(c, token);
    return c.json({ user }, 201);
  });

  router.post("/login", async (c) => {
    const body = await parseJsonBody(c.req.raw);
    const email = normalizeEmail(body.email);
    const password = typeof body.password === "string" ? body.password : "";
    if (!password) {
      throw new AppError(
        400,
        "INVALID_PASSWORD",
        "Vui lòng nhập mật khẩu.",
      );
    }

    const res = await getPool().query<AuthUser & { password_hash: string }>(
      `SELECT id, email, name, role, password_hash
       FROM users
       WHERE email = $1
       LIMIT 1`,
      [email],
    );

    const row = res.rows[0];
    if (!row || !(await verifyPassword(password, row.password_hash))) {
      throw new AppError(
        401,
        "INVALID_CREDENTIALS",
        "Email hoặc mật khẩu không chính xác.",
      );
    }

    const token = await createSessionForUser(row.id);
    writeSessionCookie(c, token);
    const user: AuthUser = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
    };
    return c.json({ user }, 200);
  });

  router.post("/logout", requireAuth, async (c) => {
    const tokenHash = c.get("sessionTokenHash");
    if (tokenHash) {
      await getPool().query(
        `UPDATE sessions
         SET revoked_at = NOW()
         WHERE token_hash = $1 AND revoked_at IS NULL`,
        [tokenHash],
      );
    }
    deleteCookie(c, SESSION_COOKIE_NAME, { path: "/" });
    return c.json({ ok: true }, 200);
  });

  router.get("/me", requireAuth, (c) => {
    return c.json({ user: c.get("currentUser") }, 200);
  });

  return router;
}
