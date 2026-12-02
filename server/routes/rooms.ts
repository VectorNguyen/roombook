import { Hono } from "hono";
import { getPool } from "../db/pool.js";
import type { AppVariables } from "../middleware/auth.js";

export interface RoomDto {
  id: string;
  name: string;
  capacity: number;
  location: string;
  colorToken: string;
}

export function createRoomsRoutes(): Hono<{ Variables: AppVariables }> {
  const router = new Hono<{ Variables: AppVariables }>();

  router.get("/", async (c) => {
    const res = await getPool().query<{
      id: string;
      name: string;
      capacity: number;
      location: string;
      color_token: string;
    }>(
      `SELECT id, name, capacity, location, color_token
       FROM rooms
       WHERE is_active = TRUE
       ORDER BY id ASC`,
    );

    const rooms: RoomDto[] = res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      capacity: r.capacity,
      location: r.location,
      colorToken: r.color_token,
    }));

    return c.json({ rooms }, 200);
  });

  return router;
}
