import { strict as assert } from "node:assert";
import { ManagementApiError, debugLog } from "auth0vant/packages/core/src/index.js";
import {
  DEFAULT_CONCURRENCY_LIMIT,
  mapWithConcurrency,
} from "auth0vant/packages/core/src/management-api/concurrency.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// Risk Assessments is two independent GET/PATCH endpoints (the top-level `settings` toggle, and
// `settings/new-device`'s own "remember this device for N days" setting), each its own fixed
// resource with no id of its own - same shape as attack-protection's own six sub-resources (see
// attackProtectionEntity.ts, which this mirrors). Every record here gets a synthetic id, purely so
// these can share one "risk-assessments" entity/directory and be addressed/pulled/pushed
// individually the same way clients or actions already are. "new-device" (not "settings/new-device"
// or "settings-new-device") since a synthetic id doubles as this entity's own flat file name - no
// slash, and no need to repeat the "settings" both share.
const RISK_ASSESSMENTS_RECORD_IDS = ["settings", "new-device"] as const;

type RiskAssessmentsRecordId = (typeof RISK_ASSESSMENTS_RECORD_IDS)[number];

function isRiskAssessmentsRecordId(id: string): id is RiskAssessmentsRecordId {
  return (RISK_ASSESSMENTS_RECORD_IDS as readonly string[]).includes(id);
}

// Dispatches to the one core management-api module this id actually belongs to.
async function fetchRiskAssessmentsRecord(
  api: Auth0ManagementApiClient,
  id: RiskAssessmentsRecordId
): Promise<Record<string, unknown>> {
  switch (id) {
    case "settings":
      return { id, ...(await api.riskAssessmentsSettings.get()) };
    case "new-device":
      return { id, ...(await api.riskAssessmentsSettingsNewDevice.get()) };
  }
}

// A 404/403 means this sub-resource isn't available on this tenant's plan - risk assessment is a
// newer, more likely to be gated feature than most - skipped rather than failing the whole pull,
// same reasoning as attackProtectionEntity.ts's own isUnconfiguredAttackProtectionError.
function isUnconfiguredRiskAssessmentsError(err: unknown): boolean {
  return err instanceof ManagementApiError && (err.status === 404 || err.status === 403);
}

// One record per sub-resource this tenant actually has available - what pullEntity.ts's bulk pull
// calls for the "risk-assessments" entity. These are independent GET calls with no relationship to
// each other, but bounded to DEFAULT_CONCURRENCY_LIMIT at a time rather than all at once - see
// concurrency.ts's own comment on why an unbounded burst is worse than it sounds.
export async function listRiskAssessmentsRecords(
  api: Auth0ManagementApiClient
): Promise<Record<string, unknown>[]> {
  const results = await mapWithConcurrency(
    RISK_ASSESSMENTS_RECORD_IDS,
    DEFAULT_CONCURRENCY_LIMIT,
    async (id) => {
      try {
        return await fetchRiskAssessmentsRecord(api, id);
      } catch (err) {
        if (isUnconfiguredRiskAssessmentsError(err)) {
          debugLog(
            `[risk-assessments] skipping "${id}" - ${(err as ManagementApiError).message}`
          );
          return null;
        }
        throw err;
      }
    }
  );
  return results.filter((record): record is Record<string, unknown> => record !== null);
}

// Re-fetches just the one sub-resource a local file already represents - pullSingleFile's "refresh
// one file" path, so refreshing e.g. "new-device.json" alone never re-pulls "settings" too.
export async function getRiskAssessmentsRecord(
  api: Auth0ManagementApiClient,
  id: string
): Promise<Record<string, unknown>> {
  assert(isRiskAssessmentsRecordId(id), `Unknown risk-assessments record id "${id}"`);
  return fetchRiskAssessmentsRecord(api, id);
}

// Dispatches a push to the matching core management-api module - the mirror of
// fetchRiskAssessmentsRecord above. `body` is the whole local record (synthetic id included), so
// every branch strips that first.
export async function updateRiskAssessmentsRecord(
  api: Auth0ManagementApiClient,
  id: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  assert(isRiskAssessmentsRecordId(id), `Unknown risk-assessments record id "${id}"`);
  const { id: _id, ...fields } = body;

  switch (id) {
    case "settings":
      return {
        id,
        ...(await api.riskAssessmentsSettings.update(
          fields as unknown as Parameters<typeof api.riskAssessmentsSettings.update>[0]
        )),
      };
    case "new-device":
      return {
        id,
        ...(await api.riskAssessmentsSettingsNewDevice.update(
          fields as unknown as Parameters<
            typeof api.riskAssessmentsSettingsNewDevice.update
          >[0]
        )),
      };
  }
}
