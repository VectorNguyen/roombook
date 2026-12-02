import { Hono } from "hono";
import { getPool, withTransaction } from "../db/pool.js";
import {
  isValidUuid,
  MAX_ACTIVE_STUDENT_BOOKINGS,
  validateCreateBookingInput,
  validateRevokeReason,
} from "../lib/bookingValidation.js";
import { AppError } from "../lib/errors.js";
import {
  APP_TIMEZONE,
  formatVnDate,
  formatVnTime,
  getTodayVnDate,
  parseVnDateBounds,
} from "../lib/time.js";
import {
  requireAdmin,
  requireAuth,
  type AppVariables,
} from "../middleware/auth.js";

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

export interface MyBookingDto extends PublicBookingDto {
  cancelledAt: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  revokedByName: string | null;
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
  cancelled_at?: Date | null;
  revoked_at?: Date | null;
  revoke_reason?: string | null;
  revoked_by_name?: string | null;
}

function mapPublicBooking(
  row: BookingRow,
  currentUserId: string | null,
  currentUserRole: "student" | "admin" | null,
): PublicBookingDto {
  const startDate = new Date(row.start_time);
  const endDate = new Date(row.end_time);
  const isOwner = Boolean(currentUserId && currentUserId === row.user_id);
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
  if (currentUserRole === "admin" || isOwner) {
    dto.ownerName = row.owner_name;
  }
  return dto;
}

function mapMyBooking(row: BookingRow): MyBookingDto {
  const base = mapPublicBooking(row, row.user_id, "student");
  return {
    ...base,
    cancelledAt: row.cancelled_at ? new Date(row.cancelled_at).toISOString() : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    revokeReason: row.revoke_reason ?? null,
    revokedByName: row.revoked_by_name ?? null,
  };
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
    const bookings = res.rows.map((row) =>
      mapPublicBooking(
        row,
        currentUser?.id ?? null,
        currentUser?.role ?? null,
      ),
    );

    return c.json({ date, timezone: APP_TIMEZONE, bookings }, 200);
  });

  router.get("/me", requireAuth, async (c) => {
    const scope = c.req.query("scope") ?? "upcoming";
    if (scope !== "upcoming" && scope !== "history") {
      throw new AppError(
        400,
        "INVALID_QUERY",
        'Tham số scope chỉ chấp nhận "upcoming" hoặc "history".',
      );
    }

    const currentUser = c.get("currentUser")!;
    const conditionSql =
      scope === "upcoming"
        ? "b.status = 'active' AND b.end_time > NOW()"
        : "(b.status <> 'active' OR b.end_time <= NOW())";
    const orderSql =
      scope === "upcoming" ? "ORDER BY b.start_time ASC" : "ORDER BY b.start_time DESC";

    const res = await getPool().query<BookingRow>(
      `SELECT b.id, b.room_id, r.name AS room_name, r.color_token AS room_color,
              b.user_id, u.name AS owner_name, b.title, b.purpose,
              b.start_time, b.end_time, b.status,
              b.cancelled_at, b.revoked_at, b.revoke_reason,
              admin_u.name AS revoked_by_name
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       JOIN users u ON u.id = b.user_id
       LEFT JOIN users admin_u ON admin_u.id = b.revoked_by
       WHERE b.user_id = $1
         AND ${conditionSql}
       ${orderSql}`,
      [currentUser.id],
    );

    return c.json({ bookings: res.rows.map(mapMyBooking) }, 200);
  });

  router.post("/", requireAuth, async (c) => {
    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      throw new AppError(400, "INVALID_JSON", "Nội dung JSON không hợp lệ.");
    }

    const input = validateCreateBookingInput(rawBody);
    const currentUser = c.get("currentUser")!;

    const created = await withTransaction(async (client) => {
      const roomRes = await client.query<{
        id: string;
        name: string;
        color_token: string;
      }>(
        "SELECT id, name, color_token FROM rooms WHERE id = $1 AND is_active = TRUE",
        [input.roomId],
      );
      if (roomRes.rows.length === 0) {
        throw new AppError(
          404,
          "ROOM_NOT_FOUND",
          `Không tìm thấy phòng học "${input.roomId}".`,
        );
      }

      if (currentUser.role === "student") {
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
          currentUser.id,
        ]);
        const countRes = await client.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM bookings
           WHERE user_id = $1
             AND status = 'active'
             AND end_time > NOW()`,
          [currentUser.id],
        );
        if (Number(countRes.rows[0].count) >= MAX_ACTIVE_STUDENT_BOOKINGS) {
          throw new AppError(
            409,
            "BOOKING_LIMIT_REACHED",
            `Mỗi sinh viên chỉ được giữ tối đa ${MAX_ACTIVE_STUDENT_BOOKINGS} lịch đang hoạt động sắp tới.`,
          );
        }
      }

      try {
        const ins = await client.query<{
          id: string;
          room_id: string;
          user_id: string;
          title: string;
          purpose: string;
          start_time: Date;
          end_time: Date;
          status: "active";
        }>(
          `INSERT INTO bookings (room_id, user_id, title, purpose, start_time, end_time, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'active')
           RETURNING id, room_id, user_id, title, purpose, start_time, end_time, status`,
          [
            input.roomId,
            currentUser.id,
            input.title,
            input.purpose,
            input.startUtc.toISOString(),
            input.endUtc.toISOString(),
          ],
        );

        const row = ins.rows[0];
        const room = roomRes.rows[0];
        return mapPublicBooking(
          {
            ...row,
            room_name: room.name,
            room_color: room.color_token,
            owner_name: currentUser.name,
          },
          currentUser.id,
          currentUser.role,
        );
      } catch (err) {
        const pgErr = err as { code?: string };
        if (pgErr?.code === "23P01") {
          throw new AppError(
            409,
            "BOOKING_CONFLICT",
            `Khung giờ ${input.startTime}–${input.endTime} tại ${roomRes.rows[0].name} đã có lịch đặt khác.`,
          );
        }
        throw err;
      }
    });

    return c.json({ booking: created }, 201);
  });

  router.post("/:id/cancel", requireAuth, async (c) => {
    const id = c.req.param("id");
    if (!isValidUuid(id)) {
      throw new AppError(
        400,
        "INVALID_BOOKING_ID",
        "Mã lịch đặt không hợp lệ.",
      );
    }

    const currentUser = c.get("currentUser")!;
    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        room_id: string;
        user_id: string;
        title: string;
        purpose: string;
        start_time: Date;
        end_time: Date;
        status: "active" | "cancelled" | "revoked";
      }>(
        `SELECT id, room_id, user_id, title, purpose, start_time, end_time, status
         FROM bookings
         WHERE id = $1
         FOR UPDATE`,
        [id],
      );

      if (existingRes.rows.length === 0) {
        throw new AppError(404, "BOOKING_NOT_FOUND", "Không tìm thấy lịch đặt.");
      }

      const row = existingRes.rows[0];
      if (row.user_id !== currentUser.id) {
        throw new AppError(
          403,
          "FORBIDDEN",
          "Bạn chỉ có quyền hủy lịch do chính mình tạo.",
        );
      }

      if (row.status !== "active") {
        throw new AppError(
          409,
          "BOOKING_NOT_ACTIVE",
          "Lịch này đã bị hủy hoặc đã bị thu hồi trước đó.",
        );
      }

      if (new Date(row.start_time).getTime() <= Date.now()) {
        throw new AppError(
          409,
          "BOOKING_ALREADY_STARTED",
          "Không thể hủy lịch đã đến hoặc đã qua giờ bắt đầu.",
        );
      }

      const upd = await client.query<{
        cancelled_at: Date;
      }>(
        `UPDATE bookings
         SET status = 'cancelled',
             cancelled_at = NOW(),
             updated_at = NOW()
         WHERE id = $1 AND status = 'active'
         RETURNING cancelled_at`,
        [id],
      );

      if (upd.rows.length === 0) {
        throw new AppError(
          409,
          "BOOKING_NOT_ACTIVE",
          "Lịch này không còn ở trạng thái hoạt động.",
        );
      }

      const roomRes = await client.query<{ name: string; color_token: string }>(
        "SELECT name, color_token FROM rooms WHERE id = $1",
        [row.room_id],
      );

      return mapMyBooking({
        ...row,
        status: "cancelled",
        cancelled_at: upd.rows[0].cancelled_at,
        room_name: roomRes.rows[0].name,
        room_color: roomRes.rows[0].color_token,
        owner_name: currentUser.name,
      });
    });

    return c.json({ booking: updated }, 200);
  });

  router.post("/:id/revoke", requireAdmin, async (c) => {
    const id = c.req.param("id");
    if (!isValidUuid(id)) {
      throw new AppError(
        400,
        "INVALID_BOOKING_ID",
        "Mã lịch đặt không hợp lệ.",
      );
    }

    let rawBody: Record<string, unknown>;
    try {
      const parsed = await c.req.json();
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new AppError(400, "INVALID_JSON", "Dữ liệu thu hồi không hợp lệ.");
      }
      rawBody = parsed as Record<string, unknown>;
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(400, "INVALID_JSON", "Nội dung JSON không hợp lệ.");
    }

    const reason = validateRevokeReason(rawBody.reason);
    const adminUser = c.get("currentUser")!;

    const updated = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        room_id: string;
        user_id: string;
        title: string;
        purpose: string;
        start_time: Date;
        end_time: Date;
        status: "active" | "cancelled" | "revoked";
      }>(
        `SELECT id, room_id, user_id, title, purpose, start_time, end_time, status
         FROM bookings
         WHERE id = $1
         FOR UPDATE`,
        [id],
      );

      if (existingRes.rows.length === 0) {
        throw new AppError(404, "BOOKING_NOT_FOUND", "Không tìm thấy lịch đặt.");
      }

      const row = existingRes.rows[0];
      if (row.status !== "active") {
        throw new AppError(
          409,
          "BOOKING_NOT_ACTIVE",
          "Lịch này đã bị hủy hoặc đã bị thu hồi trước đó.",
        );
      }

      if (new Date(row.end_time).getTime() <= Date.now()) {
        throw new AppError(
          409,
          "BOOKING_ALREADY_ENDED",
          "Không thể thu hồi lịch đã kết thúc.",
        );
      }

      const upd = await client.query<{ revoked_at: Date }>(
        `UPDATE bookings
         SET status = 'revoked',
             revoked_by = $2,
             revoked_at = NOW(),
             revoke_reason = $3,
             updated_at = NOW()
         WHERE id = $1 AND status = 'active'
         RETURNING revoked_at`,
        [id, adminUser.id, reason],
      );

      if (upd.rows.length === 0) {
        throw new AppError(
          409,
          "BOOKING_NOT_ACTIVE",
          "Lịch này không còn ở trạng thái hoạt động.",
        );
      }

      const metaRes = await client.query<{
        room_name: string;
        room_color: string;
        owner_name: string;
      }>(
        `SELECT r.name AS room_name, r.color_token AS room_color, u.name AS owner_name
         FROM rooms r, users u
         WHERE r.id = $1 AND u.id = $2`,
        [row.room_id, row.user_id],
      );

      return mapMyBooking({
        ...row,
        status: "revoked",
        revoked_at: upd.rows[0].revoked_at,
        revoke_reason: reason,
        revoked_by_name: adminUser.name,
        room_name: metaRes.rows[0].room_name,
        room_color: metaRes.rows[0].room_color,
        owner_name: metaRes.rows[0].owner_name,
      });
    });

    return c.json({ booking: updated }, 200);
  });

  return router;
}
