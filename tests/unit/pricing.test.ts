import { describe, expect, it } from "vitest";
import { totalPaise } from "@/lib/domain/pricing";
describe("totalPaise", () => {
  it("adds integer paise", () => expect(totalPaise([12500, 25000])).toBe(37500));
  it("rejects invalid prices", () => {
    for (const prices of [[], [-1], [1.5], [NaN], [2147483647, 1]]) expect(() => totalPaise(prices)).toThrow();
  });
});
