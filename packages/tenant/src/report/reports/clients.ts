import type { Auth0Client } from "auth0vant/packages/app/src/types.js";
import { renderTerminalTable } from "../utils/terminalTable.js";

export interface ClientReportRow {
  name: string;
  description: string;
  client_id: string;
  app_type: string;
}

export function toReportRows(clients: Auth0Client[]): ClientReportRow[] {
  return [...clients]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((client) => ({
      name: client.name,
      description: client.description ?? "",
      client_id: client.client_id,
      app_type: client.app_type,
    }));
}

// The file saved to reports/, if asked to - see commands/report.ts's own printAndMaybeSave.
export function buildClientsReport(clients: Auth0Client[], tenantName: string): string {
  const rows = toReportRows(clients);
  const lines = [
    "# Clients Report",
    "",
    `**Tenant:** ${tenantName}`,
    "",
    "| Name | Description | Client ID | Type |",
    "| --- | --- | --- | --- |",
    ...rows.map(
      (row) => `| ${row.name} | ${row.description} | ${row.client_id} | ${row.app_type} |`
    ),
  ];
  return lines.join("\n") + "\n";
}

// What's actually printed to the terminal - a real bordered table instead of raw Markdown pipes,
// built from the exact same rows buildClientsReport uses. Description is the one column with
// real free text in it - capped and wrapped so a long one doesn't stretch the whole table out,
// instead of growing to fit like every other (short, single-token) column here.
export function buildClientsTerminalTable(clients: Auth0Client[]): string {
  const rows = toReportRows(clients);
  return renderTerminalTable(
    ["Name", "Description", "Client ID", "Type"],
    rows.map((row) => [row.name, row.description, row.client_id, row.app_type]),
    { colWidths: [null, 40, null, null] }
  );
}
