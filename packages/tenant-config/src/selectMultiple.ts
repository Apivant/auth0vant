import type { PromptSession } from "auth0vant/packages/core/src/index.js";

// Offers "all of these at once" alongside each remaining item, and skips prompting entirely when
// there's only one item to pick from. Takes {label, value} pairs rather than bare strings so a
// caller can show a different label than the value it actually wants back (e.g. an entity's own
// display label vs. its machine name) - a caller with nothing to distinguish (file names) just
// passes label === value. `doneLabel` is the wording for "stop picking, use what's chosen so far"
// - phrased differently by each caller (e.g. "Done - clone what's chosen" vs. "Done choosing
// modules"), since it only means something in that caller's own context.
export async function selectMultiple(
  prompts: PromptSession,
  label: string,
  items: { label: string; value: string }[],
  doneLabel: string
): Promise<string[]> {
  if (items.length <= 1) return items.map((item) => item.value);

  const remaining = [...items];
  const chosen: string[] = [];
  while (remaining.length > 0) {
    const choice = await prompts.select<string>(
      chosen.length > 0 ? `${label} (${chosen.length} chosen so far)` : label,
      [
        { label: `All of these (${remaining.length})`, value: "__all__" },
        ...remaining,
        ...(chosen.length > 0 ? [{ label: doneLabel, value: "__done__" }] : []),
      ]
    );
    if (choice === "__done__") break;
    if (choice === "__all__") {
      chosen.push(...remaining.map((item) => item.value));
      break;
    }
    chosen.push(choice);
    remaining.splice(
      remaining.findIndex((item) => item.value === choice),
      1
    );
  }
  return chosen;
}
