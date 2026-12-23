import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import process from "node:process";
import {
  loadProjectConfig,
  printStepDone,
  type PromptSession,
} from "auth0vant/packages/core/src/index.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

export function deriveLogStreamName(templateDir: string): string {
  const parts = basename(templateDir).split(" > ");
  return parts.slice(1).join(" > ");
}

interface CategoryFilter {
  type: "category";
  name: string;
}

interface FilterPreset {
  label: string;
  filters?: CategoryFilter[];
}

const category = (name: string): CategoryFilter => ({ type: "category", name });

// auth.ancillary.* shows up in some Auth0 docs/SDKs but the Management API itself rejects it
// (400) - left out here so every preset is actually deployable as-is.
const FAILURE_CATEGORIES = [
  "auth.login.fail",
  "auth.logout.fail",
  "auth.signup.fail",
  "auth.silent_auth.fail",
  "auth.token_exchange.fail",
  "management.fail",
  "user.fail",
  "other",
];

const SUCCESS_CATEGORIES = [
  "auth.login.success",
  "auth.logout.success",
  "auth.signup.success",
  "auth.silent_auth.success",
  "auth.token_exchange.success",
  "management.success",
  "user.success",
  "user.notification",
];

export const FILTER_PRESETS: FilterPreset[] = [
  { label: "No filters (send every event)" },
  { label: "Errors and warnings only", filters: FAILURE_CATEGORIES.map(category) },
  { label: "Successes only", filters: SUCCESS_CATEGORIES.map(category) },
  // Everything except management.success, which fires on every single Management API call and
  // tends to dwarf every other category in volume - a practical middle ground between "no
  // filters" (can flood Slack) and the narrower presets above.
  {
    label: "Everything except noisy Management API successes",
    filters: [...FAILURE_CATEGORIES, ...SUCCESS_CATEGORIES]
      .filter((name) => name !== "management.success")
      .map(category),
  },
];

// Returns [] unconditionally - "log-streams" has no corresponding entityRegistry.ts entity at
// all (pull/push doesn't support it yet), so there's never anything for import to do with it.
export async function handleLogStream(
  templateDir: string,
  tenantDir: string,
  tenantName: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const templatePath = join(templateDir, "log-stream.json");
  assert(
    existsSync(templatePath),
    `No log-stream.json found in template: ${templateDir}`
  );

  const template = JSON.parse(readFileSync(templatePath, "utf-8")) as Record<
    string,
    unknown
  >;

  const defaultName = (template.name as string).replace("{{TENANT_NAME}}", tenantName);
  const nameInput = await prompts.text(`Log stream name (default: ${defaultName})`);
  const name = nameInput || defaultName;

  const logStreamsDir = join(tenantDir, "log-streams");
  const outputPath = join(logStreamsDir, `${name}.json`);
  assert(!existsSync(outputPath), `File already exists: ${outputPath}`);

  const filterPreset = await prompts.select(
    "Which events should this stream forward?",
    FILTER_PRESETS.map((preset) => ({ label: preset.label, value: preset }))
  );

  const { deployedAppBaseUrl } = loadProjectConfig(process.cwd());
  assert(
    deployedAppBaseUrl,
    "deployed_app_base_url must be set in the project's root .auth0vant.json to generate a " +
      "log stream's webhook endpoint."
  );

  const sink = template.sink as Record<string, unknown>;

  // The real token lives in LOG_STREAM_AUTH_TOKEN, read by the app at request time - this only
  // leaves a clue to it here so the secret itself never lands in a file committed to git.
  // auth0-deploy-cli has a real keyword-replacement mechanism
  // (AUTH0_KEYWORD_REPLACE_MAPPINGS) for exactly this; generate/push here doesn't have an
  // equivalent yet, so for now this placeholder has to be swapped in by hand (dashboard, or a
  // local uncommitted edit) before it'll actually authenticate anything.
  // TODO: wire generate/push into a real keyword-replacement step, like deploy-cli's.
  const httpAuthorization = process.env.LOG_STREAM_AUTH_TOKEN
    ? "{{LOG_STREAM_AUTH_TOKEN}}"
    : undefined;

  const output = {
    ...template,
    name,
    sink: {
      ...sink,
      httpEndpoint: (sink.httpEndpoint as string)
        .replace("{{DEPLOYED_APP_URL}}", deployedAppBaseUrl)
        .replace("{{TENANT_NAME}}", tenantName),
      ...(httpAuthorization && { httpAuthorization }),
    },
    ...(filterPreset.filters && { filters: filterPreset.filters }),
  };

  if (!existsSync(logStreamsDir)) {
    mkdirSync(logStreamsDir, { recursive: true });
  }

  writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
  printStepDone(`Created ${outputPath}`);
  return [];
}
