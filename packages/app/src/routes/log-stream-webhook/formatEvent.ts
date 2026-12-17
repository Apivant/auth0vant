import { buildDashboardUrlFromLogEvent } from "auth0vant/packages/core/src/index.js";

// The real Management API log event shape - each delivered record wraps the actual fields in a
// "data" object alongside a top-level "log_id", rather than putting them at the top level.
export interface Auth0LogEventData {
  type?: string;
  date?: string;
  user_name?: string;
  user_id?: string;
  client_name?: string;
  hostname?: string;
  environment_name?: string;
  [key: string]: unknown;
}

export interface Auth0LogEvent {
  log_id?: string;
  data?: Auth0LogEventData;
}

type Severity = "success" | "warning" | "error" | "unknown";

const SEVERITY_EMOJI: Record<Severity, string> = {
  success: "🟢",
  warning: "🟡",
  error: "🔴",
  unknown: "⚪",
};

interface EventTypeInfo {
  label: string;
  severity: Severity;
}

// Not exhaustive - the full list runs to ~90 codes
// (https://auth0.com/docs/api/management/v2/logs/log-event-type-codes). Enough for a readable
// Slack line; anything unmapped just falls back to showing its raw code with a neutral pill.
const EVENT_TYPES: Record<string, EventTypeInfo> = {
  s: { label: "Success Login", severity: "success" },
  f: { label: "Failed Login", severity: "error" },
  fp: { label: "Failed Login (wrong password)", severity: "error" },
  fu: { label: "Failed Login (invalid username/email)", severity: "error" },
  fc: { label: "Failed by Connector", severity: "error" },
  fco: { label: "Failed by CORS", severity: "error" },
  ss: { label: "Success Signup", severity: "success" },
  fs: { label: "Failed Signup", severity: "error" },
  scp: { label: "Success Change Password", severity: "success" },
  fcp: { label: "Failed Change Password", severity: "error" },
  sce: { label: "Success Change Email", severity: "success" },
  fce: { label: "Failed Change Email", severity: "error" },
  slo: { label: "Success Logout", severity: "success" },
  flo: { label: "Failed Logout", severity: "error" },
  seacft: { label: "Success Exchange (code for token)", severity: "success" },
  feacft: { label: "Failed Exchange (code for token)", severity: "error" },
  sapi: { label: "Success Management API Operation", severity: "success" },
  fapi: { label: "Failed Management API Operation", severity: "error" },
  limit_wc: { label: "Blocked Account", severity: "warning" },
  limit_mu: { label: "Blocked IP Address", severity: "warning" },
  limit_ui: { label: "Too Many Calls to /userinfo", severity: "warning" },
  du: { label: "Deleted User", severity: "warning" },
  gd_auth_succeed: { label: "Success MFA", severity: "success" },
  gd_auth_failed: { label: "Failed MFA", severity: "error" },
};

function formatTime(date: string | undefined): string {
  if (!date) return "";
  const parsed = new Date(date);
  return Number.isNaN(parsed.getTime()) ? date : `${parsed.toISOString().slice(11, 19)}Z`;
}

// Brief by design - this forwards straight to Slack, and a custom log stream can deliver a batch
// of up to a couple hundred events per call, so one verbose line each would flood the channel.
export function formatLogEventLine(event: Auth0LogEvent, tenantName: string): string {
  const data = event.data ?? {};
  const typeCode = typeof data.type === "string" ? data.type : "unknown";
  const eventType = EVENT_TYPES[typeCode];
  const emoji = SEVERITY_EMOJI[eventType?.severity ?? "unknown"];
  const label = eventType?.label ?? typeCode;
  const actor = data.user_name ?? data.user_id ?? data.client_name ?? "-";
  const time = formatTime(data.date);
  const dashboardUrl = buildDashboardUrlFromLogEvent(
    data.hostname,
    data.environment_name
  );
  const logUrl =
    dashboardUrl && event.log_id ? `${dashboardUrl}/logs/${event.log_id}` : undefined;

  return (
    `${emoji} *${tenantName}* ⋅ ${label} ⋅ ${actor}` +
    (time ? ` ⋅ ${time}` : "") +
    (logUrl ? ` ⋅ <${logUrl}|View log>` : "")
  );
}
