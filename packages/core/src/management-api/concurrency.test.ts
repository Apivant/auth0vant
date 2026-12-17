import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "./concurrency.js";

describe("mapWithConcurrency", () => {
  it("maps every item, preserving order regardless of completion order", async () => {
    const result = await mapWithConcurrency([3, 1, 2], 3, async (item) => {
      await new Promise((resolve) => setTimeout(resolve, item));
      return item * 10;
    });

    expect(result).toEqual([30, 10, 20]);
  });

  it("never runs more than `limit` at a time", async () => {
    let active = 0;
    let maxActive = 0;

    await mapWithConcurrency(
      Array.from({ length: 10 }, (_, i) => i),
      3,
      async (item) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active -= 1;
        return item;
      }
    );

    expect(maxActive).toBeLessThanOrEqual(3);
  });

  it("handles an empty list without starting any workers", async () => {
    const result = await mapWithConcurrency([], 5, async () => {
      throw new Error("should never be called");
    });

    expect(result).toEqual([]);
  });

  it("handles a limit larger than the item count", async () => {
    const result = await mapWithConcurrency([1, 2], 10, async (item) => item * 2);

    expect(result).toEqual([2, 4]);
  });
});
