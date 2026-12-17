// Walks an arbitrarily-nested value (objects and arrays) and collects every value found under a
// property named `key`, at any depth - e.g. a flow's `actions[]` is a discriminated union per
// connector type, and several variants carry a `connection_id` at different nesting depths
// depending on the action type (see management-api/flows/README.md's own note on why this
// project doesn't resolve these to names). Mirrors the shape of auth0-deploy-cli's own
// `findKeyPathWithValue`, but returns just the values - nothing here needs the path itself, only
// whether/what a given key's value is, anywhere in the tree.
export function findNestedKeyValues(value: unknown, key: string): unknown[] {
  const found: unknown[] = [];

  function walk(node: unknown): void {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (node !== null && typeof node === "object") {
      for (const [nodeKey, nodeValue] of Object.entries(
        node as Record<string, unknown>
      )) {
        if (nodeKey === key) found.push(nodeValue);
        walk(nodeValue);
      }
    }
  }

  walk(value);
  return found;
}

// The write side of the same scan: rebuilds `value`, replacing a property named `key` wherever
// its current value is a key in `replacements` (matched with the Map's own SameValueZero equality
// - works for `null` as a key, not just strings), at any depth - e.g. a flow template's
// `connection_id` is `null` as a placeholder (auth0-templates has no way to know a destination
// tenant's real vault connection id up front), resolved at generate time to that connection's
// real local id (see generate/entity-handlers/flows.ts's own resolveConnectionPlaceholder).
// `replacements`'s key type isn't restricted to `unknown` matching `key`'s own value type one
// layer up only because TS has no way to express "whatever findNestedKeyValues found" more
// narrowly - every real value found there, including `null`, is a valid key here. Leaves every
// other value, including a `key` match with no entry in `replacements`, untouched.
export function replaceNestedKeyValues(
  value: unknown,
  key: string,
  replacements: ReadonlyMap<unknown, string>
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => replaceNestedKeyValues(item, key, replacements));
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([nodeKey, nodeValue]) => {
        if (nodeKey === key && replacements.has(nodeValue)) {
          return [nodeKey, replacements.get(nodeValue)];
        }
        return [nodeKey, replaceNestedKeyValues(nodeValue, key, replacements)];
      })
    );
  }
  return value;
}
