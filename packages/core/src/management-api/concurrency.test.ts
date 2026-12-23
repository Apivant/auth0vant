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

  it("starts up to `limit` items concurrently, in the same synchronous burst", async () => {
    const order: string[] = [];

    await mapWithConcurrency([1, 2, 3, 4, 5], 5, async (item) => {
      order.push(`start-${item}`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push(`end-${item}`);
      return item;
    });

    // all 5 starts happen before any end, since they're all dispatched in the same tick rather
    // than waiting for each other - the opposite of the "first item alone" behavior this project
    // tried and reverted (see concurrency.ts's own comment on why).
    expect(order.slice(0, 5).sort()).toEqual(
      ["start-1", "start-2", "start-3", "start-4", "start-5"].sort()
    );
  });
});
