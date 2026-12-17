import { describe, expect, it } from "vitest";
import type { UserSchemaDef } from "auth0vant/packages/core/src/index.js";
import { buildUserSchemaReport, buildUserSchemaTerminalTable } from "./userSchema.js";

const schema: UserSchemaDef = {
  email: {
    type: "email",
    editable: true,
    required: true,
    id_token_claim: "email",
    access_token_claim: "petsmart.com/email",
    description: "The customer's login identifier.",
  },
  app_metadata: {
    type: "group",
    name: "App Metadata",
    description: "Custom metadata.",
    fields: {
      aos_session: {
        type: "text",
        access_token_claim: "oktatoken, is_aos_session, petsmart.com/aos_agent_id",
      },
      pods_profile: {
        type: "group",
        fields: {
          member_id: { type: "text" },
        },
      },
    },
  },
};

describe("buildUserSchemaReport", () => {
  it("renders a heading per top-level field and nests a group's own sub-fields", () => {
    const content = buildUserSchemaReport(schema);

    expect(content).toContain("# User Schema Report");
    expect(content).toContain("`email`");
    expect(content).toContain("App Metadata (`app_metadata`)");
    expect(content).toContain("`app_metadata.aos_session`");
    expect(content).toContain("`app_metadata.pods_profile.member_id`");
  });
});

describe("buildUserSchemaTerminalTable", () => {
  it("renders a bordered table with one row per field, groups included, at any nesting depth", () => {
    const output = buildUserSchemaTerminalTable(schema);

    expect(output).toContain("┌");
    expect(output).toContain("email");
    expect(output).toContain("app_metadata");
  });

  it("breaks a dotted key before each dot instead of truncating or cutting mid-segment", () => {
    const output = buildUserSchemaTerminalTable(schema);

    // cli-table3's own truncation marker - its absence means nothing was cut off.
    expect(output).not.toContain("…");
    // Each segment lands on its own line, the dot carried onto the start of the next one.
    expect(output).toContain("app_metadata");
    expect(output).toContain(".pods_profile");
    expect(output).toContain(".member_id");
    // Not split arbitrarily mid-segment.
    expect(output).not.toContain("app_metadata.");
  });

  it("wraps a long access token claim across lines instead of truncating it", () => {
    const output = buildUserSchemaTerminalTable(schema);

    expect(output).not.toContain("…");
    expect(output).toContain("oktatoken, is_aos_");
    expect(output).toContain("com/aos_agent_id");
  });
});
