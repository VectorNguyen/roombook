import { AppError } from "./errors.ts";

export const APP_TIMEZONE = "Asia/Ho_Chi_Minh";
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{2}):(\d{2})$/;

export function isValidVnDate(dateStr: string): boolean {
  const m = DATE_RE.exec(dateStr);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() + 1 === month &&
    probe.getUTCDate() === day
  );
}

export function parseVnDateBounds(dateStr: string): {
  date: string;
  startUtc: Date;
  endUtc: Date;
} {
  if (!isValidVnDate(dateStr)) {
    throw new AppError(
      400,
      "INVALID_QUERY",
      `Ngày "${dateStr}" không hợp lệ (cần định dạng YYYY-MM-DD có thực).`,
    );
  }
  const startUtc = new Date(`${dateStr}T00:00:00+07:00`);
  const endUtc = new Date(startUtc.getTime() + 24 * 60 * 60 * 1000);
  return { date: dateStr, startUtc, endUtc };
}

export function parseVnSlotToUtc(dateStr: string, timeStr: string): Date {
  if (!isValidVnDate(dateStr)) {
    throw new AppError(
      400,
      "INVALID_DATE",
      `Ngày "${dateStr}" không hợp lệ.`,
    );
  }
  const m = TIME_RE.exec(timeStr);
  if (!m) {
    throw new AppError(
      400,
      "INVALID_TIME",
      `Giờ "${timeStr}" không đúng định dạng HH:mm.`,
    );
  }
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new AppError(400, "INVALID_TIME", `Giờ "${timeStr}" không hợp lệ.`);
  }
  return new Date(`${dateStr}T${timeStr}:00+07:00`);
}

export function formatVnDate(date: Date): string {
  const shifted = new Date(date.getTime() + VN_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatVnTime(date: Date): string {
  const shifted = new Date(date.getTime() + VN_OFFSET_MS);
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function getTodayVnDate(now: Date = new Date()): string {
  return formatVnDate(now);
}

export function addDaysToVnDate(dateStr: string, deltaDays: number): string {
  const { startUtc } = parseVnDateBounds(dateStr);
  return formatVnDate(new Date(startUtc.getTime() + deltaDays * 86400000));
}
