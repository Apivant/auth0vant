import { describe, expect, it } from "vitest";
import { restoreSecretsValues } from "./secretsMerge.js";

describe("restoreSecretsValues", () => {
  it("merges each local secret's value into the matching API-response entry by name", () => {
    const result = restoreSecretsValues(
      { secrets: [{ name: "API_KEY", value: "x" }] },
      { secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }] }
    );

    expect(result).toEqual({
      secrets: [{ name: "API_KEY", value: "x", updated_at: "2026-01-01T00:00:00.000Z" }],
    });
  });

  it("leaves an entry alone when the local record has no matching secret", () => {
    const result = restoreSecretsValues(
      { secrets: [] },
      { secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }] }
    );

    expect(result).toEqual({
      secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }],
    });
  });

  it("drops a secret the API response no longer has, instead of inventing one back in", () => {
    const result = restoreSecretsValues(
      {
        secrets: [
          { name: "API_KEY", value: "x" },
          { name: "REMOVED", value: "y" },
        ],
      },
      { secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }] }
    );

    expect(result).toEqual({
      secrets: [{ name: "API_KEY", value: "x", updated_at: "2026-01-01T00:00:00.000Z" }],
    });
  });

  it("passes the response through unchanged when either side has no secrets array", () => {
    expect(restoreSecretsValues({}, { name: "My Action" })).toEqual({
      name: "My Action",
    });
    expect(restoreSecretsValues({ secrets: [] }, { name: "My Action" })).toEqual({
      name: "My Action",
    });
  });

  it("keeps every other field on the API response untouched", () => {
    const result = restoreSecretsValues(
      { secrets: [{ name: "API_KEY", value: "x" }] },
      {
        name: "My Action",
        secrets: [{ name: "API_KEY", updated_at: "2026-01-01T00:00:00.000Z" }],
      }
    );

    expect(result).toEqual({
      name: "My Action",
      secrets: [{ name: "API_KEY", value: "x", updated_at: "2026-01-01T00:00:00.000Z" }],
    });
  });
});
