import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BLANK_ACTION_TRIGGERS } from "./actions.js";

const HERE = dirname(fileURLToPath(import.meta.url));

// The committed, regenerated-by-`npm run openapi:update` reference doc is the one place this
// project keeps a copy of the real ActionTriggerTypeEnum (see update-schema.ts's "Enums" section) -
// reading it here means a `git diff tools/openapi/reference/actions.md` after that command isn't
// the only way to notice BLANK_ACTION_TRIGGERS has drifted (an id added, removed, or renamed); this
// test fails too, in CI and locally, without anyone needing to remember to check by hand. Only ids
// are compared - the reference doc carries no version info, so a trigger moving to a new major
// version isn't caught here, only a changed id set (same scope as PROMPT_NAMES's own equivalent
// check in promptsTextEntity.test.ts, which this mirrors).
function readActionTriggerTypeEnumFromReference(): string[] {
  const text = readFileSync(
    join(HERE, "../../../../../tools/openapi/reference/actions.md"),
    "utf-8"
  );
  const line = text.split("\n").find((l) => l.includes("`ActionTriggerTypeEnum`"));
  if (!line) {
    throw new Error(
      "No ActionTriggerTypeEnum line found in tools/openapi/reference/actions.md"
    );
  }
  return [...line.matchAll(/`([^`]+)`/g)]
    .map((m) => m[1])
    .filter((value) => value !== "ActionTriggerTypeEnum" && value !== "triggerId");
}

describe("BLANK_ACTION_TRIGGERS", () => {
  it("covers every id in the OpenAPI schema's ActionTriggerTypeEnum (run `npm run openapi:update` first if this fails)", () => {
    const fromReference = readActionTriggerTypeEnumFromReference();

    expect([...BLANK_ACTION_TRIGGERS.map((t) => t.id)].sort()).toEqual(
      [...fromReference].sort()
    );
  });
});
