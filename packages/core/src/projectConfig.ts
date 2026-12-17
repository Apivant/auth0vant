import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export const PROJECT_CONFIG_FILENAME = ".auth0vant.json";
const DEFAULT_LOCAL_APP_PORT = 3000;

export interface ProjectConfig {
  localAppPort: number;
  deployedAppBaseUrl?: string;
  // Where the log-stream webhook (packages/app/src/routes/log-stream-webhook) forwards incoming
  // Auth0 log events - one Slack channel for the whole running app, not per-tenant, so this lives
  // here rather than in a tenant's own (or the tenants-shared) .auth0vant.json.
  slackWebhookUrl?: string;
}

// The project's own root .auth0vant.json - not a tenant's (tenant-config's own
// loadTenantConfigFile reads a different one, keyed by tenant/tenantsRoot, for per-tenant
// settings like "domain"). This app runs on one local port and (optionally) one deployed URL no
// matter which tenant happens to be selected, so those two settings live here instead.
export function loadProjectConfig(projectDir: string): ProjectConfig {
  const filePath = resolve(projectDir, PROJECT_CONFIG_FILENAME);
  if (!existsSync(filePath)) return { localAppPort: DEFAULT_LOCAL_APP_PORT };

  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(filePath, "utf-8"));
  } catch {
    console.warn(`Warning: ${filePath} is not valid JSON. Ignoring it.`);
    return { localAppPort: DEFAULT_LOCAL_APP_PORT };
  }
  if (typeof parsed !== "object" || parsed === null) {
    console.warn(`Warning: ${filePath} must be a JSON object. Ignoring it.`);
    return { localAppPort: DEFAULT_LOCAL_APP_PORT };
  }

  const { local_app_port, deployed_app_base_url, slack_webhook_url } = parsed as Record<
    string,
    unknown
  >;
  return {
    localAppPort:
      typeof local_app_port === "number" ? local_app_port : DEFAULT_LOCAL_APP_PORT,
    deployedAppBaseUrl:
      typeof deployed_app_base_url === "string" && deployed_app_base_url !== ""
        ? deployed_app_base_url.replace(/\/$/, "")
        : undefined,
    slackWebhookUrl:
      typeof slack_webhook_url === "string" && slack_webhook_url !== ""
        ? slack_webhook_url
        : undefined,
  };
}
