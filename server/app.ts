import { Hono } from "hono";
import { errorResponse } from "./lib/errors.js";
import { attachSession, type AppVariables } from "./middleware/auth.js";
import { createAdminRoutes } from "./routes/admin.js";
import { createAuthRoutes } from "./routes/auth.js";
import { createBookingsRoutes } from "./routes/bookings.js";
import { createRoomsRoutes } from "./routes/rooms.js";

export function createApp(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.use("/api/*", attachSession);
  app.route("/api/auth", createAuthRoutes());
  app.route("/api/rooms", createRoomsRoutes());
  app.route("/api/bookings", createBookingsRoutes());
  app.route("/api/admin", createAdminRoutes());

  app.notFound((c) =>
    c.json(
      { error: { code: "NOT_FOUND", message: "Không tìm thấy đường dẫn API." } },
      404,
    ),
  );

  app.onError((err, c) => errorResponse(c, err));

  return app;
}
