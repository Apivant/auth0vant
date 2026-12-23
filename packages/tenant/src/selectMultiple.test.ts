import { describe, expect, it, vi } from "vitest";
import type { PromptSession } from "auth0vant/packages/core/src/index.js";
import { selectMultiple } from "./selectMultiple.js";

function fakePrompts(...answers: string[]): PromptSession {
  const select = vi.fn();
  for (const answer of answers) select.mockResolvedValueOnce(answer);
  return { select } as unknown as PromptSession;
}

describe("selectMultiple", () => {
  it("returns every item's value with no prompt when there's zero or one item", async () => {
    const prompts = fakePrompts();

    expect(await selectMultiple(prompts, "Pick", [], "Done")).toEqual([]);
    expect(
      await selectMultiple(prompts, "Pick", [{ label: "Only", value: "only" }], "Done")
    ).toEqual(["only"]);
  });

  it("returns every value when 'All of these' is chosen", async () => {
    const prompts = fakePrompts("__all__");

    const result = await selectMultiple(
      prompts,
      "Pick",
      [
        { label: "A", value: "a" },
        { label: "B", value: "b" },
      ],
      "Done"
    );

    expect(result).toEqual(["a", "b"]);
  });

  it("accumulates one-at-a-time picks until 'Done' is chosen", async () => {
    const prompts = fakePrompts("a", "c", "__done__");

    const result = await selectMultiple(
      prompts,
      "Pick",
      [
        { label: "A", value: "a" },
        { label: "B", value: "b" },
        { label: "C", value: "c" },
      ],
      "Done"
    );

    expect(result).toEqual(["a", "c"]);
  });

  it("stops automatically once every item has been picked one at a time", async () => {
    const prompts = fakePrompts("a", "b");

    const result = await selectMultiple(
      prompts,
      "Pick",
      [
        { label: "A", value: "a" },
        { label: "B", value: "b" },
      ],
      "Done"
    );

    expect(result).toEqual(["a", "b"]);
  });

  it("doesn't offer 'Done' until at least one item has been picked", async () => {
    const select = vi.fn().mockResolvedValueOnce("__done__").mockResolvedValueOnce("a");
    const prompts = { select } as unknown as PromptSession;

    await selectMultiple(
      prompts,
      "Pick",
      [
        { label: "A", value: "a" },
        { label: "B", value: "b" },
      ],
      "Done"
    );

    const firstCallOptions = select.mock.calls[0]![1] as { value: string }[];
    expect(firstCallOptions.some((option) => option.value === "__done__")).toBe(false);
  });

  it("uses the caller's own doneLabel wording", async () => {
    const prompts = fakePrompts("a", "__done__");

    await selectMultiple(
      prompts,
      "Pick",
      [
        { label: "A", value: "a" },
        { label: "B", value: "b" },
      ],
      "Finished picking"
    );

    const secondCallOptions = (prompts.select as ReturnType<typeof vi.fn>).mock
      .calls[1]![1] as { label: string; value: string }[];
    expect(secondCallOptions.find((option) => option.value === "__done__")?.label).toBe(
      "Finished picking"
    );
  });
});
