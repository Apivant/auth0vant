import type { Management } from "auth0";
import type { UserSchemaDef } from "auth0vant/packages/core/src/tenantUserSchema.js";
import type { EntityDefinition } from "./entityRegistry.js";
import {
  validateActionModules,
  validateActions,
} from "./validate/entity-handlers/actions/index.js";
import { validateClients } from "./validate/entity-handlers/clients/index.js";
import { isFindingSkipped, loadSkipConfig } from "./validate/utils/skipConfig.js";
import {
  resolveConfiguredTenantTag,
  type TenantTag,
} from "./validate/utils/tenantTag.js";
import type { Finding, FindingLevel } from "./validate/utils/types.js";

// Mirrors validate/runValidate.ts's own per-entity dispatch (SUPPORTED_ENTITIES/loadAndValidate),
// scoped down to validating one already-loaded record instead of every file for an entity read
// fresh from disk. Needs a new entry here whenever an entity gets both a validate handler and an
// entityRegistry.ts entry.
const SINGLE_RECORD_VALIDATORS: Partial<
  Record<
    string,
    (
      record: Record<string, unknown>,
      tenantTag: TenantTag | undefined,
      userSchema: UserSchemaDef | null
    ) => Promise<Finding[]>
  >
> = {
  "clients": (record, tenantTag) =>
    validateClients([record as Management.Client], tenantTag),
  "actions": (record, tenantTag, userSchema) =>
    validateActions([record], userSchema, tenantTag),
  "action-modules": (record, tenantTag) => validateActionModules([record], tenantTag),
};

// Finding levels severe enough to be worth a deploy-time interruption - `recommended`/
// `informational` findings exist for `demo validate` to surface, but aren't shown or confirmed
// on here.
const WARNING_LEVELS: readonly FindingLevel[] = ["critical", "important"];

export function filterWarningFindings(findings: Finding[]): Finding[] {
  return findings.filter((finding) => WARNING_LEVELS.includes(finding.level));
}

// Returns null when this entity type has no validator wired up yet (nothing to check), or the
// record's findings - already filtered through the tenant's skip config, same as `demo validate`
// - otherwise. Skip config and tenant_tag are both re-read fresh on every call (loadSkipConfig/
// resolveConfiguredTenantTag do no caching), so an edit to either tenant's .auth0vant.json takes
// effect on the very next validate, not just the next watch session.
export async function validateChangedRecord(
  tenantDir: string,
  tenantsRoot: string,
  entity: EntityDefinition,
  record: Record<string, unknown>,
  userSchema: UserSchemaDef | null = null
): Promise<Finding[] | null> {
  const validate = SINGLE_RECORD_VALIDATORS[entity.name];
  if (!validate) return null;

  const tenantTag = resolveConfiguredTenantTag(tenantDir, tenantsRoot);
  const skipConfig = loadSkipConfig(tenantDir, tenantsRoot);
  const findings = await validate(record, tenantTag, userSchema);
  return findings.filter((finding) => !isFindingSkipped(finding, skipConfig));
}
