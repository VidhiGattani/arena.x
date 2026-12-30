import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/health/ready/route";

const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: async () => ({ execute }) }));

describe("database readiness", () => {
  beforeEach(() => {
    execute.mockReset();
  });

  it("checks PostgreSQL and returns an uncached success", async () => {
    execute.mockResolvedValue([{ "?column?": 1 }]);

    const response = await GET();

    expect(execute).toHaveBeenCalledOnce();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ready" });
  });

  it("returns an uncached 503 when the database query fails", async () => {
    execute.mockRejectedValue(new Error("Private connection details"));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "The service is temporarily unavailable.",
      },
    });
  });
});
