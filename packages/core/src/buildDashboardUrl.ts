function buildAuth0AppUrl(tenantSlug: string, envSlug: string): string {
  return `https://manage.${envSlug}.auth0app.com/dashboard/pi/${tenantSlug}`;
}

function buildAuth0ComUrl(tenantSlug: string, region: string): string {
  return `https://manage.auth0.com/dashboard/${region}/${tenantSlug}`;
}

// Builds the Auth0 Dashboard URL for a tenant from its domain; returns "" for a domain that
// doesn't match either known pattern (e.g. a custom domain). The domain's second segment is the
// dynamic part of a *.auth0app.com dashboard host (e.g. "discounttire" or "cic-demo-platform" -
// this org runs more than one non-production environment, not just the one named
// "cic-demo-platform"), not a fixed value.
export function buildDashboardUrl(tenantDomain: string): string {
  const auth0AppMatch = tenantDomain.match(/^([^.]+)\.([^.]+)\.auth0app\.com$/);
  if (auth0AppMatch) {
    return buildAuth0AppUrl(auth0AppMatch[1]!, auth0AppMatch[2]!);
  }

  const auth0Match = tenantDomain.match(/^([^.]+)\.([^.]+)\.auth0\.com$/);
  if (auth0Match) {
    return buildAuth0ComUrl(auth0Match[1]!, auth0Match[2]!);
  }

  return "";
}

// A log event's own hostname doesn't always reveal the right dashboard flavor (a custom domain
// carries no clue at all), but Auth0 log events for this org's tenants also carry an
// "environment_name" field that does: "prod-*" names a real production tenant - same
// manage.auth0.com dashboard buildDashboardUrl already builds from hostname - anything else names
// one of the shared non-production auth0app.com environments, where environment_name itself
// (not whatever buildDashboardUrl would parse out of hostname) is the dynamic part of that
// dashboard's host.
export function buildDashboardUrlFromLogEvent(
  hostname: string | undefined,
  environmentName: string | undefined
): string {
  if (!hostname || !environmentName) return "";

  if (environmentName.startsWith("prod-")) {
    return buildDashboardUrl(hostname);
  }

  const tenantSlug = hostname.split(".")[0];
  return tenantSlug ? buildAuth0AppUrl(tenantSlug, environmentName) : "";
}
