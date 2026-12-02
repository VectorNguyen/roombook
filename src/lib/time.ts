const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export const TIME_SLOTS_30M: string[] = Array.from({ length: 28 }, (_, idx) => {
  const totalMin = 7 * 60 + idx * 30;
  const hh = String(Math.floor(totalMin / 60)).padStart(2, "0");
  const mm = String(totalMin % 60).padStart(2, "0");
  return `${hh}:${mm}`;
});

export const END_TIME_OPTIONS: string[] = Array.from({ length: 28 }, (_, idx) => {
  const totalMin = 7 * 60 + 30 + idx * 30;
  const hh = String(Math.floor(totalMin / 60)).padStart(2, "0");
  const mm = String(totalMin % 60).padStart(2, "0");
  return `${hh}:${mm}`;
});

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
}

export function calcSlotSpan(startTime: string, endTime: string): number {
  const diff = timeToMinutes(endTime) - timeToMinutes(startTime);
  return Math.max(1, Math.round(diff / 30));
}

export function getDefaultEndTime(startTime: string): string {
  const startMin = timeToMinutes(startTime);
  const endMin = Math.min(21 * 60, startMin + 60);
  const hh = String(Math.floor(endMin / 60)).padStart(2, "0");
  const mm = String(endMin % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function getTodayVn(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + VN_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysVn(dateStr: string, deltaDays: number): string {
  const base = new Date(`${dateStr}T00:00:00+07:00`);
  const next = new Date(base.getTime() + deltaDays * 86400000);
  return getTodayVn(next);
}

export function isSlotInPastVn(
  dateStr: string,
  timeStr: string,
  now: Date = new Date(),
): boolean {
  const slotUtc = new Date(`${dateStr}T${timeStr}:00+07:00`);
  return slotUtc.getTime() <= now.getTime();
}

export function formatDisplayDateVn(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00+07:00`);
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
}

export function formatTimestampVn(isoStr: string | null): string {
  if (!isoStr) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date(isoStr));
}
