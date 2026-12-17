import { debugLog } from "../../logger.js";

// Auth0's GET /tenants/settings always returns these four in hours - the `*_in_minutes` sibling
// each one has on write (confirmed in the installed SDK's UpdateTenantSettingsRequestContent,
// requests.d.ts - not present on the hours-only GetTenantSettingsResponseContent) is write-only,
// so a value read back from the API always needs converting before it can be stored at rest in
// minutes. The hours fields only accept whole integers on write, so any tenant with a sub-hour
// session/idle timeout (set at minute granularity in the dashboard) comes back from GET as a
// fraction that then fails PATCH validation if round-tripped through the hours field unchanged -
// storing at rest in minutes avoids that entirely.
const HOUR_FIELDS = [
  "session_lifetime",
  "idle_session_lifetime",
  "ephemeral_session_lifetime",
  "idle_ephemeral_session_lifetime",
] as const;

function hoursToMinutes(hours: number): number {
  return Math.round(hours * 60);
}

// Applied to a get()/update() response before it's written to local config - converts each hours
// field Auth0 returned into its minutes sibling, so settings.json never stores the hours shape.
export function convertLifetimesToMinutes(
  settings: Record<string, unknown>,
  context: string
): Record<string, unknown> {
  const result = { ...settings };
  for (const field of HOUR_FIELDS) {
    if (field in result && typeof result[field] === "number") {
      const minutesField = `${field}_in_minutes`;
      debugLog(
        `[${context}] converting "${field}" to "${minutesField}" - stored at rest in minutes`
      );
      result[minutesField] = hoursToMinutes(result[field] as number);
      delete result[field];
    }
  }
  return result;
}
