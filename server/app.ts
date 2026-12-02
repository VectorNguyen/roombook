import { Hono } from "hono";
import { errorResponse } from "./lib/errors.ts";
import { attachSession, type AppVariables } from "./middleware/auth.ts";
import { createAuthRoutes } from "./routes/auth.ts";

export function createApp(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.use("/api/*", attachSession);
  app.route("/api/auth", createAuthRoutes());

  app.notFound((c) =>
    c.json(
      { error: { code: "NOT_FOUND", message: "Không tìm thấy đường dẫn API." } },
      404,
    ),
  );

  app.onError((err, c) => errorResponse(c, err));

  return app;
}
