import { describe, expect, it } from "vitest";
import {
  addDaysVn,
  calcSlotSpan,
  END_TIME_OPTIONS,
  getDefaultEndTime,
  isSlotInPastVn,
  TIME_SLOTS_30M,
} from "../src/lib/time.ts";

describe("Frontend VN time helpers (src/lib/time.ts)", () => {
  it("generates 28 thirty-minute slots from 07:00 to 20:30 and end times from 07:30 to 21:00", () => {
    expect(TIME_SLOTS_30M).toHaveLength(28);
    expect(TIME_SLOTS_30M[0]).toBe("07:00");
    expect(TIME_SLOTS_30M[TIME_SLOTS_30M.length - 1]).toBe("20:30");
    expect(END_TIME_OPTIONS[0]).toBe("07:30");
    expect(END_TIME_OPTIONS[END_TIME_OPTIONS.length - 1]).toBe("21:00");
  });

  it("computes colSpan and default end times accurately", () => {
    expect(calcSlotSpan("09:00", "10:30")).toBe(3);
    expect(calcSlotSpan("07:00", "07:30")).toBe(1);
    expect(getDefaultEndTime("09:00")).toBe("10:00");
    expect(getDefaultEndTime("20:30")).toBe("21:00");
  });

  it("shifts VN dates across month/year boundaries and checks past slots in +07:00", () => {
    expect(addDaysVn("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysVn("2026-12-01", -1)).toBe("2026-11-30");

    const nowUtc = new Date("2026-12-10T02:30:00Z"); // 09:30 VN
    expect(isSlotInPastVn("2026-12-10", "09:00", nowUtc)).toBe(true);
    expect(isSlotInPastVn("2026-12-10", "09:30", nowUtc)).toBe(true);
    expect(isSlotInPastVn("2026-12-10", "10:00", nowUtc)).toBe(false);
  });
});
