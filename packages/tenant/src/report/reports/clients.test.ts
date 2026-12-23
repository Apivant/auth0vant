import { describe, expect, it } from "vitest";
import type { Auth0Client } from "auth0vant/packages/app/src/types.js";
import {
  buildClientsReport,
  buildClientsTerminalTable,
  toReportRows,
} from "./clients.js";

const clients: Auth0Client[] = [
  {
    client_id: "zzz999",
    name: "Zeta App",
    description: "The second app, alphabetically last",
    app_type: "spa",
    grant_types: ["authorization_code"],
    token_endpoint_auth_method: "none",
    callbacks: [],
    allowed_logout_urls: [],
    web_origins: [],
  },
  {
    client_id: "abc123",
    name: "Alpha App",
    app_type: "regular_web",
    grant_types: ["authorization_code"],
    token_endpoint_auth_method: "client_secret_post",
    callbacks: [],
    allowed_logout_urls: [],
    web_origins: [],
  },
];

describe("toReportRows", () => {
  it("sorts by name and defaults a missing description to an empty string", () => {
    expect(toReportRows(clients)).toEqual([
      {
        name: "Alpha App",
        description: "",
        client_id: "abc123",
        app_type: "regular_web",
      },
      {
        name: "Zeta App",
        description: "The second app, alphabetically last",
        client_id: "zzz999",
        app_type: "spa",
      },
    ]);
  });
});

describe("buildClientsReport", () => {
  it("renders a Markdown table with the tenant name and every client", () => {
    const content = buildClientsReport(clients, "my-tenant");

    expect(content).toContain("# Clients Report");
    expect(content).toContain("**Tenant:** my-tenant");
    expect(content).toContain("| Name | Description | Client ID | Type |");
    expect(content).toContain("| Alpha App |  | abc123 | regular_web |");
    expect(content).toContain(
      "| Zeta App | The second app, alphabetically last | zzz999 | spa |"
    );
  });
});

describe("buildClientsTerminalTable", () => {
  it("renders a bordered table with every client", () => {
    const output = buildClientsTerminalTable(clients);

    expect(output).toContain("┌");
    expect(output).toContain("Alpha App");
    expect(output).toContain("Zeta App");
    expect(output).toContain("The second app, alphabetically last");
  });
});
