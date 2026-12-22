// A cross-entity reference written as a plain, self-describing sentinel - "$$<entityName>:
// <matchValue>$$", e.g. "$$forms:Email Verification with OTP$$". Deliberately a different
// delimiter from keywordPlaceholders.ts's own "##NAME##" convention, not an extension of it
// (confirmed with the user, 2026-12-18): "##NAME##" resolution is for a tenant's own .env-backed
// secrets/dynamic values, and those never belong in a code sidecar (actions'/action-modules' own
// `secrets[]` field is where a real secret lives, populated from the JSON file - each tenant is
// its own isolated environment, so there's nothing else legitimately "dynamic" to substitute into
// a committed code.js/custom-script/.liquid file). Checked this session: zero existing "##NAME##"
// placeholders in any code sidecar across this repo or auth0-templates - only ever in plain JSON
// fields (e.g. attack-protection/captcha.json's reCAPTCHA secret). Also chosen specifically to not
// collide with Terraform's own "${...}" interpolation syntax, since this same tenant content also
// feeds a Terraform-generation path (plan 002).
//
// Unlike actions' modules[] (a structured field resolved by a bespoke, entity-specific function -
// see resolveActionModuleReferences.ts), this marker is self-describing: it names the entity type
// it points at directly, so one generic resolver (resolveCrossReferences.ts) can resolve every
// entity's markers with no per-entity declaration at all. It can appear in a plain JSON field (a
// Form's own flow_id) or embedded inside a code sidecar string (an Action's code field, e.g.
// `api.prompt.render("$$forms:My Form$$")`) - both are just string content either way once a
// record is read off disk (see localEntityFiles.ts's readEntityRecord: a codeField's sidecar
// content becomes a plain string property on the record, same as any JSON field).
const CROSS_REFERENCE_PATTERN = /\$\$([a-z][a-z0-9-]*):([^$]+)\$\$/g;

export interface CrossReference {
  refEntityName: string;
  matchValue: string;
}

// The marker to write wherever a cross-entity reference's real id isn't known yet - at clone time
// (copying a source tenant record whose reference points at something not yet in the destination
// tenant) or at generate time (a template's own reference to a sibling entity, resolved the same
// way whether or not that sibling happens to be created in the same run - see forms.ts's/flows.ts's
// own broadened placeholder resolvers, which call this directly).
export function buildCrossReferenceMarker(
  refEntityName: string,
  matchValue: string
): string {
  return `$$${refEntityName}:${matchValue}$$`;
}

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

// Every distinct cross-reference marker found anywhere in `value`, recursing through
// arrays/objects/strings the same way keywordPlaceholders.ts's own findPlaceholderNames does for
// "##NAME##" - including a codeField entity's own code, which is just another plain string
// property on the record by the time this runs.
export function findCrossReferences(value: unknown): CrossReference[] {
  const found = new Map<string, CrossReference>();
  walk(value, (str) => {
    for (const match of str.matchAll(CROSS_REFERENCE_PATTERN)) {
      const [full, refEntityName, matchValue] = match;
      found.set(full, { refEntityName: refEntityName!, matchValue: matchValue! });
    }
    return str;
  });
  return [...found.values()];
}

// Replaces every cross-reference marker in `record` using `resolveOne` (a live API lookup - see
// resolveCrossReferences.ts) - a no-op, no calls made, when `record` has no marker at all. Each
// distinct marker is resolved once even if it appears more than once in the record.
export async function resolveCrossReferenceMarkers(
  record: Record<string, unknown>,
  resolveOne: (reference: CrossReference) => Promise<string>
): Promise<Record<string, unknown>> {
  const references = findCrossReferences(record);
  if (references.length === 0) return record;

  const replacements = new Map<string, string>();
  for (const reference of references) {
    replacements.set(
      buildCrossReferenceMarker(reference.refEntityName, reference.matchValue),
      await resolveOne(reference)
    );
  }

  return walk(record, (str) => {
    let result = str;
    for (const [marker, value] of replacements) {
      result = result.split(marker).join(value);
    }
    return result;
  }) as Record<string, unknown>;
}
