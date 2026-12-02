import { Hono } from "hono";
import { getPool } from "../db/pool.ts";
import { AppError } from "../lib/errors.ts";
import {
  APP_TIMEZONE,
  formatVnDate,
  formatVnTime,
  getTodayVnDate,
  parseVnDateBounds,
} from "../lib/time.ts";
import type { AppVariables } from "../middleware/auth.ts";

export interface PublicBookingDto {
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
  isOwner: boolean;
  ownerName?: string;
}

interface BookingRow {
  id: string;
  room_id: string;
  room_name: string;
  room_color: string;
  user_id: string;
  owner_name: string;
  title: string;
  purpose: string;
  start_time: Date;
  end_time: Date;
  status: "active" | "cancelled" | "revoked";
}

export function createBookingsRoutes(): Hono<{ Variables: AppVariables }> {
  const router = new Hono<{ Variables: AppVariables }>();

  router.get("/", async (c) => {
    const dateParam = c.req.query("date") ?? getTodayVnDate();
    const roomIdParam = (c.req.query("roomId") ?? "all").trim();
    const { date, startUtc, endUtc } = parseVnDateBounds(dateParam);

    if (roomIdParam !== "all") {
      const roomCheck = await getPool().query<{ id: string }>(
        "SELECT id FROM rooms WHERE id = $1 AND is_active = TRUE",
        [roomIdParam],
      );
      if (roomCheck.rows.length === 0) {
        throw new AppError(
          400,
          "INVALID_QUERY",
          `Phòng "${roomIdParam}" không tồn tại.`,
        );
      }
    }

    const params: unknown[] = [startUtc.toISOString(), endUtc.toISOString()];
    let roomFilterSql = "";
    if (roomIdParam !== "all") {
      params.push(roomIdParam);
      roomFilterSql = `AND b.room_id = $${params.length}`;
    }

    const res = await getPool().query<BookingRow>(
      `SELECT b.id, b.room_id, r.name AS room_name, r.color_token AS room_color,
              b.user_id, u.name AS owner_name, b.title, b.purpose,
              b.start_time, b.end_time, b.status
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       JOIN users u ON u.id = b.user_id
       WHERE b.status = 'active'
         AND b.start_time >= $1
         AND b.start_time < $2
         ${roomFilterSql}
       ORDER BY b.start_time ASC`,
      params,
    );

    const currentUser = c.get("currentUser");
    const bookings: PublicBookingDto[] = res.rows.map((row) => {
      const startDate = new Date(row.start_time);
      const endDate = new Date(row.end_time);
      const isOwner = Boolean(currentUser && currentUser.id === row.user_id);
      const dto: PublicBookingDto = {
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
        isOwner,
      };
      if (currentUser?.role === "admin" || isOwner) {
        dto.ownerName = row.owner_name;
      }
      return dto;
    });

    return c.json({ date, timezone: APP_TIMEZONE, bookings }, 200);
  });

  return router;
}
