import { describe, expect, it } from "vitest";
import { sanitizeConnectionString } from "../server/db/pool.js";
import { verifyPassword } from "../server/lib/crypto.js";

describe("Security & Production Hardening Regressions", () => {
  it("strips sslmode from Supabase connection strings while preserving other query params", () => {
    const cleaned = sanitizeConnectionString(
      "postgresql://postgres.ref:pw@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=require&pgbouncer=true",
    );
    expect(cleaned).not.toContain("sslmode=");
    expect(cleaned).toContain("pgbouncer=true");
  });

  it("rejects malformed non-hex password hash instead of returning true on zero-length buffer", async () => {
    await expect(verifyPassword("anything", "deadbeef:zzzz")).resolves.toBe(
      false,
    );
    await expect(verifyPassword("anything", "deadbeef:")).resolves.toBe(false);
  });
});
