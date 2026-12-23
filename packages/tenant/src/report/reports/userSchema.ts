import type {
  UserSchemaDef,
  PrimitiveFieldDef,
  GroupFieldDef,
} from "auth0vant/packages/core/src/index.js";
import {
  breakBeforeDots,
  noWordBoundaryCell,
  renderTerminalTable,
} from "../utils/terminalTable.js";

function formatPrimitiveField(
  key: string,
  def: PrimitiveFieldDef,
  headingLevel: string,
  parentKey?: string
): string {
  const fullKey = parentKey ? `${parentKey}.${key}` : key;
  const displayName = def.name ?? key.replace(/_/g, " ");
  const heading = def.name ? `${displayName} (\`${fullKey}\`)` : `\`${fullKey}\``;

  const props: string[] = [`- **Type:** \`${def.type}\``];
  if (def.editable) props.push(`- **Editable:** Yes`);
  if (def.id_token_claim) props.push(`- **ID token claim:** \`${def.id_token_claim}\``);
  if (def.access_token_claim)
    props.push(`- **Access token claim:** \`${def.access_token_claim}\``);
  if (def.required) props.push(`- **Required:** Yes`);

  const lines = [`${headingLevel} ${heading}`, "", props.join("\n")];
  if (def.description) lines.push("", def.description);

  return lines.join("\n");
}

function formatGroupField(
  key: string,
  def: GroupFieldDef,
  headingLevel: string,
  parentKey?: string
): string {
  const fullKey = parentKey ? `${parentKey}.${key}` : key;
  const displayName = def.name ?? key.replace(/_/g, " ");
  const heading = def.name ? `${displayName} (\`${fullKey}\`)` : `\`${fullKey}\``;

  const lines = [`${headingLevel} ${heading}`];
  if (def.description) lines.push("", def.description);

  const subHeadingLevel = `${headingLevel}#`;
  for (const [subKey, subDef] of Object.entries(def.fields)) {
    lines.push(
      "",
      subDef.type === "group"
        ? formatGroupField(subKey, subDef, subHeadingLevel, fullKey)
        : formatPrimitiveField(subKey, subDef, subHeadingLevel, fullKey)
    );
  }

  return lines.join("\n");
}

// The file saved to reports/, if asked to - nested headings, one section per field (a group's own
// sub-fields nested one heading level deeper) - see commands/report.ts's own printAndMaybeSave.
export function buildUserSchemaReport(schema: UserSchemaDef): string {
  const sections = Object.entries(schema).map(([key, def]) =>
    def.type === "group"
      ? formatGroupField(key, def as GroupFieldDef, "###")
      : formatPrimitiveField(key, def as PrimitiveFieldDef, "###")
  );
  return ["# User Schema Report", "", sections.join("\n\n---\n\n")].join("\n") + "\n";
}

export interface UserSchemaReportRow {
  key: string;
  name: string;
  type: string;
  editable: string;
  required: string;
  idTokenClaim: string;
  accessTokenClaim: string;
  description: string;
}

// Flattens the schema's own nesting into one row per field, group rows included - a group has no
// type/editable/required/claim of its own (GroupFieldDef carries none of those), so those cells
// are just blank for it, same as the Markdown report leaves them out of a group's own heading.
// Unlike getUserSchemaFields (tenantUserSchema.ts), this walks every field regardless of
// `editable` and to any nesting depth - a report is a full reference, not just what the create-
// user form renders.
function toReportRows(schema: UserSchemaDef, parentKey?: string): UserSchemaReportRow[] {
  return Object.entries(schema).flatMap(([key, def]): UserSchemaReportRow[] => {
    const fullKey = parentKey ? `${parentKey}.${key}` : key;
    const name = def.name ?? key.replace(/_/g, " ");

    if (def.type === "group") {
      const groupRow: UserSchemaReportRow = {
        key: fullKey,
        name,
        type: "group",
        editable: "",
        required: "",
        idTokenClaim: "",
        accessTokenClaim: "",
        description: def.description ?? "",
      };
      return [groupRow, ...toReportRows(def.fields, fullKey)];
    }

    return [
      {
        key: fullKey,
        name,
        type: def.type,
        editable: def.editable ? "Yes" : "",
        required: def.required ? "Yes" : "",
        idTokenClaim: def.id_token_claim ?? "",
        accessTokenClaim: def.access_token_claim ?? "",
        description: def.description ?? "",
      },
    ];
  });
}

// What's actually printed to the terminal - a real bordered table instead of nested Markdown
// headings, built from the same fields buildUserSchemaReport covers (just flattened - see
// toReportRows). No separate Name column here - Key already identifies the field, and dropping
// the (usually redundant) display name keeps this reference-sized instead of needlessly wide; the
// saved Markdown still shows both. Key wraps at its own dot-separated segments (breakBeforeDots)
// rather than an arbitrary character cut - column width left auto so it sizes to the widest
// segment, not the whole key. The two claim columns are typically one long unbroken token with no
// natural break point, so they get a character-level wrap instead (noWordBoundaryCell). Description
// is real prose, so it keeps the default word-boundary wrap.
export function buildUserSchemaTerminalTable(schema: UserSchemaDef): string {
  const rows = toReportRows(schema);
  return renderTerminalTable(
    [
      "Key",
      "Type",
      "Editable",
      "Required",
      "ID Token Claim",
      "Access Token Claim",
      "Description",
    ],
    rows.map((row) => [
      breakBeforeDots(row.key),
      row.type,
      row.editable,
      row.required,
      noWordBoundaryCell(row.idTokenClaim),
      noWordBoundaryCell(row.accessTokenClaim),
      row.description,
    ]),
    { colWidths: [null, null, null, null, 16, 20, 30] }
  );
}
