import { describe, expect, it } from "vitest";
import { ids } from "@/lib/booking/common";
import { signature, verified } from "@/lib/domain/signatures";
describe("booking inputs", () => {
  it("requires one to six distinct seat IDs", () => {
    for (const input of [[], [1, 1], [1, 2, 3, 4, 5, 6, 7], [0]])
      expect(ids.safeParse(input).success).toBe(false);
    expect(ids.parse([1, 2])).toEqual([1, 2]);
  });
  it("binds signatures to the original bytes", () => {
    const sig = signature("payload", "secret");
    expect(verified("payload", sig, "secret")).toBe(true);
    expect(verified("other", sig, "secret")).toBe(false);
    expect(verified("payload", "invalid", "secret")).toBe(false);
  });
});
