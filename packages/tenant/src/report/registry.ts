// One entry per report commands/report.ts can generate - add one here (and the corresponding
// reports/<name>.ts) to make a new report available; the menu, --report flag, and file-save
// behavior all read from this list rather than being hand-maintained in commands/report.ts. Mirrors
// entityRegistry.ts's own ENTITY_REGISTRY/findEntityDefinition shape.
export interface ReportDefinition {
  // Matches the --report flag value, and this report's file name when saved (resolveReportPath's
  // reportName) - see commands/report.ts.
  name: string;
  // Short human-friendly name - combined with description below into this report's option in the
  // interactive "Which report do you want to generate?" menu - see reportMenuLabel().
  displayName: string;
  // What this report covers - shown alongside displayName in the menu (reportMenuLabel()).
  description: string;
  // Whether this report can be saved to a file in addition to printing to the terminal - see
  // commands/report.ts's printAndMaybeSave, which skips the "Save this report to a file?" prompt
  // entirely for a report where this is false.
  hasFileOutput: boolean;
}

export const REPORT_REGISTRY: ReportDefinition[] = [
  {
    name: "clients",
    displayName: "Clients",
    description: "names, descriptions, client IDs, and application types",
    hasFileOutput: true,
  },
  {
    name: "user-schema",
    displayName: "User schema",
    description: "this project's user-schema.ts fields",
    hasFileOutput: true,
  },
  {
    name: "tenants",
    displayName: "Tenants",
    description: "local tenants' name, type, domain, and management token readiness",
    hasFileOutput: false,
  },
];

export function findReportDefinition(name: string): ReportDefinition | undefined {
  return REPORT_REGISTRY.find((report) => report.name === name);
}

// The one format the report-selection prompt shows an entry in - "<displayName> - <description>" -
// see commands/report.ts's own menu.
export function reportMenuLabel(report: ReportDefinition): string {
  return `${report.displayName} - ${report.description}`;
}
