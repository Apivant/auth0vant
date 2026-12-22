import type { UserSchemaDef } from "auth0vant/packages/core/src/tenantUserSchema.js";
import {
  getEntityFiles,
  loadAndValidate,
  SUPPORTED_ENTITIES,
} from "./validate/runValidate.js";
import { isFindingSkipped, loadSkipConfig } from "./validate/utils/skipConfig.js";
import { resolveConfiguredTenantTag } from "./validate/utils/tenantTag.js";
import type { Finding } from "./validate/utils/types.js";

// watch's "ON" validate mode - the same per-entity checks `demo validate` itself runs, but scoped
// down to whatever's currently being watched, and silent (no `log`, which defaults to raw
// console.log in loadAndValidate - unsafe to call while a pinned menu prompt may be active, see
// watch.ts's own printInfo/printIssue). Skip config and tenant_tag are both re-read fresh here
// (loadSkipConfig/resolveConfiguredTenantTag do no caching of their own), so an edit to either
// tenant's .auth0vant.json takes effect on the very next validate, same as a standalone
// `demo validate` run.
export async function validateWatchedFiles(
  tenantDir: string,
  tenantsRoot: string,
  watchedEntityNames: readonly string[],
  userSchema: UserSchemaDef | null
): Promise<Finding[]> {
  const tenantTag = resolveConfiguredTenantTag(tenantDir, tenantsRoot);
  const entities = SUPPORTED_ENTITIES.filter(
    (entity) =>
      watchedEntityNames.includes(entity) && getEntityFiles(tenantDir, entity).length > 0
  );

  const allFindings = (
    await Promise.all(
      entities.map((entity) =>
        loadAndValidate(tenantDir, entity, userSchema, tenantTag, () => {})
      )
    )
  ).flat();

  const skipConfig = loadSkipConfig(tenantDir, tenantsRoot);
  return allFindings.filter((finding) => !isFindingSkipped(finding, skipConfig));
}
