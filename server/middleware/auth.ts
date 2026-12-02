import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { getPool } from "../db/pool.js";
import { hashSessionToken } from "../lib/crypto.js";
import { AppError } from "../lib/errors.js";

export const SESSION_COOKIE_NAME = "rb_session";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: "student" | "admin";
}

export interface AppVariables {
  currentUser: AuthUser | null;
  sessionTokenHash: string | null;
}

export const attachSession = createMiddleware<{ Variables: AppVariables }>(
  async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE_NAME);
    if (!token) {
      c.set("currentUser", null);
      c.set("sessionTokenHash", null);
      await next();
      return;
    }

    const tokenHash = hashSessionToken(token);
    const res = await getPool().query<AuthUser>(
      `SELECT u.id, u.email, u.name, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash],
    );

    if (res.rows.length === 0) {
      c.set("currentUser", null);
      c.set("sessionTokenHash", null);
    } else {
      c.set("currentUser", res.rows[0]);
      c.set("sessionTokenHash", tokenHash);
    }

    await next();
  },
);

export const requireAuth = createMiddleware<{ Variables: AppVariables }>(
  async (c, next) => {
    const user = c.get("currentUser");
    if (!user) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Vui lòng đăng nhập để thực hiện thao tác này.",
      );
    }
    await next();
  },
);

export const requireAdmin = createMiddleware<{ Variables: AppVariables }>(
  async (c, next) => {
    const user = c.get("currentUser");
    if (!user) {
      throw new AppError(
        401,
        "UNAUTHORIZED",
        "Vui lòng đăng nhập để thực hiện thao tác này.",
      );
    }
    if (user.role !== "admin") {
      throw new AppError(
        403,
        "FORBIDDEN",
        "Chỉ quản trị viên mới có quyền thực hiện thao tác này.",
      );
    }
    await next();
  },
);
