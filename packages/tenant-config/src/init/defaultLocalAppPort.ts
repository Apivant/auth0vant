// Classic telephone-keypad letter mapping - every entry maps to a digit between 2 and 9, so a
// port built from it never comes out privileged (<1024) or with a leading zero.
const KEYPAD_DIGITS: Record<string, string> = {
  a: "2",
  b: "2",
  c: "2",
  d: "3",
  e: "3",
  f: "3",
  g: "4",
  h: "4",
  i: "4",
  j: "5",
  k: "5",
  l: "5",
  m: "6",
  n: "6",
  o: "6",
  p: "7",
  q: "7",
  r: "7",
  s: "7",
  t: "8",
  u: "8",
  v: "8",
  w: "9",
  x: "9",
  y: "9",
  z: "9",
};

// A memorable default local_app_port, spelled out from the tenant name's first 4 letters the way
// old phone numbers spelled out words (e.g. "acme" -> 2263) - skips any digits/"-"/"_" a tenant
// name is otherwise allowed to contain, falling back to "2" for a name with fewer than 4 letters.
export function defaultLocalAppPort(tenantName: string): number {
  const letters = tenantName
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .slice(0, 4);
  const digits = Array.from(
    { length: 4 },
    (_, i) => KEYPAD_DIGITS[letters[i]] ?? "2"
  ).join("");
  return Number(digits);
}
