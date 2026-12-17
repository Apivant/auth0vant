// Downloads Auth0's Management API OpenAPI schema and derives a readable, greppable reference
// from it - see agents/skills/update-auth0-openapi-schema.md for why this exists and when to
// re-run it. Everything this writes under reference/ is meant to be committed (small, diffable,
// and the actual payoff); the raw schema itself lives under .cache/ (gitignored - regenerated on
// every run, not meant to be read directly).

import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SCHEMA_URL = "https://auth0.com/docs/oas/management/v2/management-api-oas.json";
const HERE = dirname(fileURLToPath(import.meta.url));
const CACHE_FILE = join(HERE, ".cache", "management-api-oas.json");
const REFERENCE_DIR = join(HERE, "reference");

// Entities Auth0 has deprecated outright in favor of a newer replacement (rules/rulesConfigs and
// hooks were both superseded by actions) - excluded entirely rather than just flagged, so this
// reference never points anyone at building something new against them. Add a group's top-level
// `x-operation-group` name here (see reference/index.md for the exact names once generated) to
// exclude it the same way.
const EXCLUDED_GROUPS = new Set(["rules", "rulesConfigs", "hooks"]);

interface OpenApiParameter {
  name?: string;
  schema?: { $ref?: string };
}

interface OpenApiOperation {
  "summary"?: string;
  "description"?: string;
  "operationId"?: string;
  "deprecated"?: boolean;
  "x-release-lifecycle"?: string;
  "x-operation-name"?: string;
  // Inconsistent in the real schema - sometimes a bare string, sometimes an array. Always
  // normalized to an array before use (see normalizeGroup below) - don't trust the raw shape.
  "x-operation-group"?: string | string[];
  "security"?: { oAuth2ClientCredentials?: string[] }[];
  "parameters"?: OpenApiParameter[];
}

interface OpenApiSchema {
  info?: { version?: string };
  paths: Record<string, Record<string, OpenApiOperation>>;
  // Only the one shape this file actually reads off a schema object - a bare string enum. Plenty
  // of other schema shapes exist in the real file (objects, allOf, nested refs); nothing here
  // needs them, so they're not modeled.
  components?: { schemas?: Record<string, { enum?: string[] }> };
}

interface EnumParameter {
  // The parameter's own name (e.g. "prompt"), not the schema's - a path/query parameter can reuse
  // the same enum schema under a different name across operations, and the parameter name is what
  // a reader actually sees in the Path column.
  paramName: string;
  // The schema's own name (e.g. "PromptGroupNameEnum") - also what a `$ref` elsewhere in the
  // schema (or the installed SDK's generated types) calls it, so it's worth keeping both.
  schemaName: string;
  values: string[];
}

interface OperationRecord {
  method: string;
  path: string;
  operationId: string;
  group: string[];
  operationName: string;
  sdkCall: string;
  summary: string;
  scopes: string[];
  lifecycle: string | null;
  deprecationNote: string | null;
  enumParams: EnumParameter[];
}

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"] as const;

async function downloadSchema(): Promise<OpenApiSchema> {
  const response = await fetch(SCHEMA_URL);
  if (!response.ok) {
    throw new Error(
      `Failed to download schema: ${response.status} ${response.statusText}`
    );
  }
  const text = await response.text();
  await mkdir(dirname(CACHE_FILE), { recursive: true });
  await writeFile(CACHE_FILE, text);
  return JSON.parse(text) as OpenApiSchema;
}

// The real schema mixes a bare string ("actions") and an array (["guardian", "factors", "email"])
// for this same field across different operations - normalizing here is what keeps every other
// function from having to know that.
function normalizeGroup(raw: string | string[] | undefined): string[] {
  if (raw === undefined) return [];
  return Array.isArray(raw) ? raw : [raw];
}

// Never set to `true` anywhere in the real schema (confirmed against the live file, not assumed) -
// the only signal a handful of deprecated operations actually carry is a "deprecat..." mention in
// their own description text. Even that's incomplete: Auth0's phone-factor provider endpoints
// behave identically to their sms-factor siblings (both reject writes with "Insufficient
// privileges to use this deprecated feature") but only the sms ones say so in this schema - a live
// pull against a real tenant is still the only fully reliable signal. See the skill doc.
function extractDeprecationNote(op: OpenApiOperation): string | null {
  const text = `${op.summary ?? ""} ${op.description ?? ""}`;
  if (!/deprecat/i.test(text)) return null;
  return (op.description ?? op.summary ?? "").trim();
}

function extractScopes(op: OpenApiOperation): string[] {
  for (const requirement of op.security ?? []) {
    if (requirement.oAuth2ClientCredentials) return requirement.oAuth2ClientCredentials;
  }
  return [];
}

// A path/query parameter typed as a bare enum (e.g. "prompt" → `#/components/schemas/
// PromptGroupNameEnum`) names a fixed set of values this project sometimes has to hardcode
// locally (see packages/tenant-config/src/promptsTextEntity.ts's PROMPT_NAMES) - surfacing that
// set here means the existing "re-run openapi:update, git diff reference/" workflow (see the
// skill doc) catches it growing/shrinking the same way it already catches a path or scope
// changing, instead of a hardcoded list silently drifting out of sync. Only a direct `$ref` to a
// schema with its own `enum` array is handled - a parameter whose schema is inlined, or an enum
// buried inside a request/response body schema, isn't (out of scope: this project has never
// needed to hardcode one of those).
function extractEnumParams(
  op: OpenApiOperation,
  schemas: Record<string, { enum?: string[] }>
): EnumParameter[] {
  const enumParams: EnumParameter[] = [];
  for (const param of op.parameters ?? []) {
    const ref = param.schema?.$ref;
    if (!param.name || !ref) continue;

    const schemaName = ref.replace("#/components/schemas/", "");
    const values = schemas[schemaName]?.enum;
    if (values) enumParams.push({ paramName: param.name, schemaName, values });
  }
  return enumParams;
}

function toOperationRecords(schema: OpenApiSchema): OperationRecord[] {
  const schemas = schema.components?.schemas ?? {};
  const records: OperationRecord[] = [];
  for (const [path, methods] of Object.entries(schema.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      if (!HTTP_METHODS.includes(method as (typeof HTTP_METHODS)[number])) continue;

      const group = normalizeGroup(op["x-operation-group"]);
      if (EXCLUDED_GROUPS.has(group[0])) continue;

      const operationName = op["x-operation-name"] ?? "";
      records.push({
        method: method.toUpperCase(),
        path,
        operationId: op.operationId ?? "",
        group,
        operationName,
        sdkCall: [...group, operationName].filter(Boolean).join("."),
        summary: op.summary ?? "",
        scopes: extractScopes(op),
        lifecycle: op["x-release-lifecycle"] ?? null,
        deprecationNote: extractDeprecationNote(op),
        enumParams: extractEnumParams(op, schemas),
      });
    }
  }
  return records;
}

function escapeTableCell(value: string): string {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

// The same enum schema is often referenced by several operations in one group (e.g. "prompt"
// shows up on both customText.get/set and partials.get/set) - deduped here by schema name so the
// rendered section lists each one once, not once per operation that happens to use it.
function collectGroupEnums(records: OperationRecord[]): EnumParameter[] {
  const bySchemaName = new Map<string, EnumParameter>();
  for (const record of records) {
    for (const enumParam of record.enumParams) {
      bySchemaName.set(enumParam.schemaName, enumParam);
    }
  }
  return [...bySchemaName.values()].sort((a, b) =>
    a.schemaName.localeCompare(b.schemaName)
  );
}

function renderGroupMarkdown(group: string, records: OperationRecord[]): string {
  const sorted = [...records].sort(
    (a, b) => a.sdkCall.localeCompare(b.sdkCall) || a.path.localeCompare(b.path)
  );
  const rows = sorted.map((r) => {
    const notes = r.deprecationNote
      ? "⚠️ deprecated - see description in operations.json"
      : "";
    return `| ${r.method} | \`${r.path}\` | \`${r.sdkCall}\` | ${r.scopes.join(", ")} | ${escapeTableCell(r.summary)} | ${notes} |`;
  });

  const groupEnums = collectGroupEnums(records);
  const enumsSection = groupEnums.length
    ? `\n## Enums\n\n${groupEnums
        .map(
          (e) =>
            `- \`${e.schemaName}\` (\`${e.paramName}\` parameter): ${e.values.map((v) => `\`${v}\``).join(", ")}`
        )
        .join("\n")}\n`
    : "";

  return `# ${group}

${records.length} operation${records.length === 1 ? "" : "s"}. Regenerate with \`npm run openapi:update\` (see
\`agents/skills/update-auth0-openapi-schema.md\`). Full detail (descriptions, request/response
schema refs) is in \`operations.json\`, keyed by \`operationId\`.

| Method | Path | SDK call | Scopes | Summary | Notes |
|---|---|---|---|---|---|
${rows.join("\n")}
${enumsSection}`;
}

function renderIndexMarkdown(
  allRecords: OperationRecord[],
  schemaVersion: string
): string {
  const byGroup = new Map<string, number>();
  for (const r of allRecords) {
    const top = r.group[0] ?? "(ungrouped)";
    byGroup.set(top, (byGroup.get(top) ?? 0) + 1);
  }
  const rows = [...byGroup.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([group, count]) => `| [${group}](./${group}.md) | ${count} |`);

  return `# Auth0 Management API reference

Generated from Auth0's published OpenAPI schema (version ${schemaVersion}), grouped by its
\`x-operation-group\` (the same chain the Node SDK's own namespaces use - e.g.
\`guardian.factors.email\` here means \`client.guardian.factors.email.<method>()\` in the SDK).
Regenerate with \`npm run openapi:update\`; see \`agents/skills/update-auth0-openapi-schema.md\`
for when and how.

${allRecords.length} operations across ${byGroup.size} groups.

| Group | Operations |
|---|---|
${rows.join("\n")}
`;
}

async function writeReference(
  records: OperationRecord[],
  schemaVersion: string
): Promise<void> {
  await mkdir(REFERENCE_DIR, { recursive: true });

  await writeFile(
    join(REFERENCE_DIR, "operations.json"),
    JSON.stringify(
      { schemaVersion, generatedAt: new Date().toISOString(), operations: records },
      null,
      2
    ) + "\n"
  );

  const byGroup = new Map<string, OperationRecord[]>();
  for (const r of records) {
    const top = r.group[0] ?? "(ungrouped)";
    const list = byGroup.get(top) ?? [];
    list.push(r);
    byGroup.set(top, list);
  }

  for (const [group, groupRecords] of byGroup) {
    await writeFile(
      join(REFERENCE_DIR, `${group}.md`),
      renderGroupMarkdown(group, groupRecords)
    );
  }

  await writeFile(
    join(REFERENCE_DIR, "index.md"),
    renderIndexMarkdown(records, schemaVersion)
  );

  // Removes a group's own file once it's no longer generated - a group dropped from the schema,
  // renamed, or added to EXCLUDED_GROUPS - so a stale file never lingers just because a past run
  // once wrote it.
  const currentFileNames = new Set([
    "index.md",
    "operations.json",
    ...[...byGroup.keys()].map((group) => `${group}.md`),
  ]);
  for (const fileName of await readdir(REFERENCE_DIR)) {
    if (!currentFileNames.has(fileName)) {
      await rm(join(REFERENCE_DIR, fileName));
    }
  }
}

async function main(): Promise<void> {
  console.log(`Downloading ${SCHEMA_URL} ...`);
  const schema = await downloadSchema();
  const schemaVersion = schema.info?.version ?? "unknown";
  console.log(`Downloaded schema version ${schemaVersion}. Parsing operations...`);

  const records = toOperationRecords(schema);
  console.log(`Found ${records.length} operations. Writing reference/ ...`);

  await writeReference(records, schemaVersion);
  console.log(`Done. See ${join(REFERENCE_DIR, "index.md")}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
