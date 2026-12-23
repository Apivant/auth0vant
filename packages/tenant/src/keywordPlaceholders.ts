import { strict as assert } from "node:assert";

// Matches the ##NAME## keyword-replacement convention already used in committed tenant config
// (e.g. tenants/<tenant>/attack-protection/captcha.json's "##CAPTCHA_RECAPTCHA_V2_SECRET##") and
// by the legacy auth0-deploy-cli path's AUTH0_KEYWORD_REPLACE_MAPPINGS (see
// src/scripts/utils/deployConfig.ts) - reused here so existing config keeps meaning the same
// thing, just without that path's separate "declare every name you'll use first" step: any
// ##NAME## found in a record is resolved straight from the tenant's own env, nothing to declare.
const PLACEHOLDER_PATTERN = /##([A-Za-z0-9_]+)##/g;

function walk(value: unknown, fn: (str: string) => string): unknown {
  if (typeof value === "string") return fn(value);
  if (Array.isArray(value)) return value.map((item) => walk(item, fn));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        walk(item, fn),
      ])
    );
  }
  return value;
}

// Every ##NAME## placeholder referenced anywhere in `value` - recurses through arrays/objects so
// a nested field (e.g. an action's secrets[].value) is found the same as a top-level one.
export function findPlaceholderNames(value: unknown): Set<string> {
  const names = new Set<string>();
  walk(value, (str) => {
    for (const match of str.matchAll(PLACEHOLDER_PATTERN)) names.add(match[1]);
    return str;
  });
  return names;
}

export interface ResolvedPlaceholders {
  resolved: Record<string, unknown>;
  // Only the names actually referenced in this record, with the values they resolved to - what
  // remaskPlaceholders needs to undo this afterward, without re-scanning or re-reading env.
  values: Map<string, string>;
}

// Replaces every ##NAME## placeholder in `record` with env[NAME] - throws naming the first
// placeholder whose env var isn't set (or is blank) in the tenant's own .env, so a half-filled
// clone (see cloneEntity.ts) never pushes a blank secret silently. `sourceLabel` (e.g.
// "actions/My Action") is just for that error message.
export function resolvePlaceholders(
  record: Record<string, unknown>,
  env: Record<string, string>,
  sourceLabel: string
): ResolvedPlaceholders {
  const values = new Map<string, string>();
  for (const name of findPlaceholderNames(record)) {
    const value = env[name];
    assert(
      value,
      `"${sourceLabel}" references "##${name}##", but "${name}" isn't set (or is blank) in ` +
        `this tenant's .env file.`
    );
    values.set(name, value);
  }

  const resolved = walk(record, (str) =>
    str.replace(PLACEHOLDER_PATTERN, (full, name: string) => values.get(name) ?? full)
  ) as Record<string, unknown>;

  return { resolved, values };
}

// Reverses resolvePlaceholders on whatever the API handed back from a create/update call -
// replaces any literal occurrence of a resolved value with its own ##NAME## placeholder again, so
// a value that comes back echoed in the response (unlike an Action's write-only secrets, which
// never do) doesn't end up as a live secret on disk the moment it's written back.
export function remaskPlaceholders(
  record: Record<string, unknown>,
  values: Map<string, string>
): Record<string, unknown> {
  if (values.size === 0) return record;
  return walk(record, (str) => {
    let result = str;
    for (const [name, value] of values) {
      if (value) result = result.split(value).join(`##${name}##`);
    }
    return result;
  }) as Record<string, unknown>;
}
