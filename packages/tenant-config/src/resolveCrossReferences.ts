import { strict as assert } from "node:assert";
import { resolveCrossReferenceMarkers } from "./crossReferenceMarkers.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";
import { findEntityDefinition } from "./entityRegistry.js";

// Generic cross-entity-reference resolution, run for every entity right before create/update (see
// pushEntity.ts's pushSingleFile/importSingleFile) - unlike actions' own resolveReferences
// (resolveActionModuleReferences.ts, still entity-specific for modules[]), this needs no per-entity
// declaration at all: a cross-reference marker (crossReferenceMarkers.ts) already names the entity
// type it points at, so this just finds every one in the record, looks that entity up in
// ENTITY_REGISTRY, and queries the *live destination tenant* (entity.list) for a record whose
// referenceMatchField (or identifierField, when unset) equals the marker's own matchValue - the
// same "look it up against the live tenant, not a local file" approach
// resolveActionModuleReferences.ts already uses for modules, chosen here deliberately for the same
// reason: it resolves clone's cross-tenant case and generate's same-batch-sibling case with the
// same code path, since by the time this runs for a dependent entity, a correctly-ordered
// multi-entity run (orderEntitiesByDependency in commands/push.ts, ENTITY_REGISTRY's own
// registration order in solutions.ts - see that file) has already had the chance to import whatever
// it depends on. A no-op (no API calls at all) for the overwhelming majority of records, which
// carry no marker.
export async function resolveCrossReferences(
  api: Auth0ManagementApiClient,
  record: Record<string, unknown>
): Promise<Record<string, unknown>> {
  return resolveCrossReferenceMarkers(record, async ({ refEntityName, matchValue }) => {
    const refEntity = findEntityDefinition(refEntityName);
    assert(
      refEntity,
      `Cross-reference marker "$$${refEntityName}:${matchValue}$$" points at "${refEntityName}", ` +
        "which isn't a registered entity."
    );
    assert(
      refEntity.list,
      `Cross-reference marker "$$${refEntityName}:${matchValue}$$" can't be resolved - ` +
        `"${refEntityName}" has no list().`
    );

    const matchField = refEntity.referenceMatchField ?? refEntity.identifierField;
    assert(
      matchField,
      `Cross-reference marker "$$${refEntityName}:${matchValue}$$" can't be resolved - ` +
        `"${refEntityName}" has no referenceMatchField or identifierField to match against.`
    );

    const candidates = await refEntity.list(api);
    const match = candidates.find((candidate) => candidate[matchField] === matchValue);
    assert(
      match,
      `Cross-reference marker "$$${refEntityName}:${matchValue}$$" doesn't match any ` +
        `"${refEntityName}" record on this tenant yet - import/push it first, then re-run this.`
    );

    const id = match[refEntity.identifierField as string];
    assert(
      typeof id === "string",
      `"${refEntityName}" record matching "${matchValue}" has no real ` +
        `"${refEntity.identifierField}".`
    );
    return id;
  });
}
