import { AppError } from "./errors.ts";
import {
  addDaysToVnDate,
  getTodayVnDate,
  isValidVnDate,
  parseVnSlotToUtc,
} from "./time.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_RE = /^(\d{2}):(\d{2})$/;

export const OPEN_HOUR_MINUTES = 7 * 60;
export const CLOSE_HOUR_MINUTES = 21 * 60;
export const MIN_DURATION_MINUTES = 30;
export const MAX_DURATION_MINUTES = 180;
export const MAX_ADVANCE_DAYS = 14;
export const MAX_ACTIVE_STUDENT_BOOKINGS = 3;

export interface ValidatedBookingInput {
  roomId: string;
  date: string;
  startTime: string;
  endTime: string;
  startUtc: Date;
  endUtc: Date;
  title: string;
  purpose: string;
}

export function isValidUuid(id: string): boolean {
  return UUID_RE.test(id);
}

export function validateRevokeReason(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new AppError(
      400,
      "INVALID_REVOKE_REASON",
      "Vui lòng nhập lý do thu hồi lịch (từ 5 đến 300 ký tự).",
    );
  }
  const trimmed = raw.trim();
  if (trimmed.length < 5 || trimmed.length > 300) {
    throw new AppError(
      400,
      "INVALID_REVOKE_REASON",
      "Lý do thu hồi phải có từ 5 đến 300 ký tự.",
    );
  }
  return trimmed;
}

function parseMinutesOn30MinGrid(timeStr: unknown, label: string): {
  value: string;
  minutes: number;
} {
  if (typeof timeStr !== "string") {
    throw new AppError(
      400,
      "INVALID_TIME",
      `${label} không hợp lệ (cần định dạng HH:mm).`,
    );
  }
  const trimmed = timeStr.trim();
  const match = TIME_RE.exec(trimmed);
  if (!match) {
    throw new AppError(
      400,
      "INVALID_TIME",
      `${label} "${trimmed}" không đúng định dạng HH:mm.`,
    );
  }
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || (mm !== 0 && mm !== 30)) {
    throw new AppError(
      400,
      "INVALID_TIME_STEP",
      `${label} phải nằm trên bước 30 phút (:00 hoặc :30).`,
    );
  }
  return { value: trimmed, minutes: hh * 60 + mm };
}

export function validateCreateBookingInput(
  raw: unknown,
  now: Date = new Date(),
): ValidatedBookingInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new AppError(400, "INVALID_PAYLOAD", "Dữ liệu đặt phòng không hợp lệ.");
  }
  const body = raw as Record<string, unknown>;

  const roomId = typeof body.roomId === "string" ? body.roomId.trim() : "";
  if (!roomId) {
    throw new AppError(400, "INVALID_ROOM", "Vui lòng chọn phòng học.");
  }

  const date = typeof body.date === "string" ? body.date.trim() : "";
  if (!isValidVnDate(date)) {
    throw new AppError(
      400,
      "INVALID_DATE",
      "Ngày đặt phòng không hợp lệ (định dạng YYYY-MM-DD).",
    );
  }

  const todayVn = getTodayVnDate(now);
  const maxDateVn = addDaysToVnDate(todayVn, MAX_ADVANCE_DAYS);
  if (date > maxDateVn) {
    throw new AppError(
      400,
      "DATE_TOO_FAR",
      `Chỉ được đặt phòng trước tối đa ${MAX_ADVANCE_DAYS} ngày.`,
    );
  }

  const start = parseMinutesOn30MinGrid(body.startTime, "Giờ bắt đầu");
  const end = parseMinutesOn30MinGrid(body.endTime, "Giờ kết thúc");

  if (start.minutes < OPEN_HOUR_MINUTES || end.minutes > CLOSE_HOUR_MINUTES) {
    throw new AppError(
      400,
      "OUTSIDE_OPERATING_HOURS",
      "Khung giờ hoạt động hợp lệ là từ 07:00 đến 21:00.",
    );
  }

  const duration = end.minutes - start.minutes;
  if (duration <= 0) {
    throw new AppError(
      400,
      "INVALID_TIME_RANGE",
      "Giờ bắt đầu phải trước giờ kết thúc.",
    );
  }
  if (duration < MIN_DURATION_MINUTES || duration > MAX_DURATION_MINUTES) {
    throw new AppError(
      400,
      "INVALID_DURATION",
      "Thời lượng mỗi lần đặt phải từ 30 phút đến tối đa 3 giờ.",
    );
  }

  const startUtc = parseVnSlotToUtc(date, start.value);
  const endUtc = parseVnSlotToUtc(date, end.value);
  if (startUtc.getTime() <= now.getTime()) {
    throw new AppError(
      400,
      "PAST_BOOKING",
      "Không thể đặt khung giờ trong quá khứ.",
    );
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (title.length < 3 || title.length > 100) {
    throw new AppError(
      400,
      "INVALID_TITLE",
      "Tiêu đề buổi học cần có từ 3 đến 100 ký tự.",
    );
  }

  const purpose =
    typeof body.purpose === "string" ? body.purpose.trim() : "";
  if (purpose.length > 300) {
    throw new AppError(
      400,
      "INVALID_PURPOSE",
      "Mục đích đặt phòng tối đa 300 ký tự.",
    );
  }

  return {
    roomId,
    date,
    startTime: start.value,
    endTime: end.value,
    startUtc,
    endUtc,
    title,
    purpose,
  };
}
