import { Hono } from "hono";
import { getPool } from "../db/pool.js";
import { AppError } from "../lib/errors.js";
import {
  formatVnDate,
  formatVnTime,
  parseVnDateBounds,
} from "../lib/time.js";
import { requireAdmin, type AppVariables } from "../middleware/auth.js";

export interface AdminBookingDto {
  id: string;
  roomId: string;
  roomName: string;
  roomColor: string;
  title: string;
  purpose: string;
  date: string;
  startTime: string;
  endTime: string;
  startIso: string;
  endIso: string;
  status: "active" | "cancelled" | "revoked";
  ownerName: string;
  ownerEmail: string;
  cancelledAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  revokedByName: string | null;
}

const VALID_STATUSES = new Set(["all", "active", "cancelled", "revoked"]);

export function createAdminRoutes(): Hono<{ Variables: AppVariables }> {
  const router = new Hono<{ Variables: AppVariables }>();

  router.get("/bookings", requireAdmin, async (c) => {
    const dateParam = c.req.query("date")?.trim() ?? "";
    const roomIdParam = c.req.query("roomId")?.trim() ?? "all";
    const statusParam = c.req.query("status")?.trim() ?? "all";

    if (!VALID_STATUSES.has(statusParam)) {
      throw new AppError(
        400,
        "INVALID_QUERY",
        "Trạng thái lọc không hợp lệ (all, active, cancelled, revoked).",
      );
    }

    const clauses: string[] = [];
    const params: unknown[] = [];

    if (dateParam) {
      const { startUtc, endUtc } = parseVnDateBounds(dateParam);
      params.push(startUtc.toISOString(), endUtc.toISOString());
      clauses.push(
        `b.start_time >= $${params.length - 1} AND b.start_time < $${params.length}`,
      );
    }

    if (roomIdParam && roomIdParam !== "all") {
      params.push(roomIdParam);
      clauses.push(`b.room_id = $${params.length}`);
    }

    if (statusParam !== "all") {
      params.push(statusParam);
      clauses.push(`b.status = $${params.length}`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

    const res = await getPool().query<{
      id: string;
      room_id: string;
      room_name: string;
      room_color: string;
      title: string;
      purpose: string;
      start_time: Date;
      end_time: Date;
      status: "active" | "cancelled" | "revoked";
      owner_name: string;
      owner_email: string;
      cancelled_at: Date | null;
      revoked_at: Date | null;
      revoke_reason: string | null;
      revoked_by_name: string | null;
    }>(
      `SELECT b.id, b.room_id, r.name AS room_name, r.color_token AS room_color,
              b.title, b.purpose, b.start_time, b.end_time, b.status,
              u.name AS owner_name, u.email AS owner_email,
              b.cancelled_at, b.revoked_at, b.revoke_reason,
              admin_u.name AS revoked_by_name
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       JOIN users u ON u.id = b.user_id
       LEFT JOIN users admin_u ON admin_u.id = b.revoked_by
       ${whereSql}
       ORDER BY b.start_time DESC
       LIMIT 200`,
      params,
    );

    const bookings: AdminBookingDto[] = res.rows.map((row) => {
      const startDate = new Date(row.start_time);
      const endDate = new Date(row.end_time);
      return {
        id: row.id,
        roomId: row.room_id,
        roomName: row.room_name,
        roomColor: row.room_color,
        title: row.title,
        purpose: row.purpose,
        date: formatVnDate(startDate),
        startTime: formatVnTime(startDate),
        endTime: formatVnTime(endDate),
        startIso: startDate.toISOString(),
        endIso: endDate.toISOString(),
        status: row.status,
        ownerName: row.owner_name,
        ownerEmail: row.owner_email,
        cancelledAt: row.cancelled_at
          ? new Date(row.cancelled_at).toISOString()
          : null,
        revokedAt: row.revoked_at
          ? new Date(row.revoked_at).toISOString()
          : null,
        revokeReason: row.revoke_reason ?? null,
        revokedByName: row.revoked_by_name ?? null,
      };
    });

    return c.json({ bookings }, 200);
  });

  return router;
}
