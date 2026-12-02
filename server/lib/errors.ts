import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export class AppError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;

  constructor(status: ContentfulStatusCode, code: string, message: string) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export function errorResponse(c: Context, err: unknown): Response {
  if (err instanceof AppError) {
    return c.json(
      { error: { code: err.code, message: err.message } },
      err.status,
    );
  }

  const pgErr = err as { code?: string };
  if (pgErr?.code === "23P01") {
    return c.json(
      {
        error: {
          code: "BOOKING_CONFLICT",
          message: "Khung giờ này đã có lịch đặt khác trong cùng phòng.",
        },
      },
      409,
    );
  }
  if (pgErr?.code === "22P02") {
    return c.json(
      {
        error: {
          code: "INVALID_INPUT",
          message: "Định dạng dữ liệu không hợp lệ.",
        },
      },
      400,
    );
  }

  console.error("Unhandled server error:", err);
  return c.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.",
      },
    },
    500,
  );
}
