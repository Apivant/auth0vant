import { createRequire } from "node:module";

const _require = createRequire(import.meta.url);

export interface AttackProtectionConfig {
  botDetection?: unknown;
  breachedPasswordDetection?: unknown;
  bruteForceProtection?: unknown;
  // No @auth0/auth0-checkmate analyzer exists for this sub-resource (unlike every other key
  // here) - its one check (attackProtectionPhoneProviderProtectionDefaultBackoff.ts) is hand-
  // written against this config field directly, not routed through loadCheck below.
  phoneProviderProtection?: { type?: string };
  suspiciousIpThrottling?: unknown;
}

export type CheckmateItem = {
  field: string;
  status: string;
  value?: string | number | boolean;
};
export type CheckmateResult = { details: CheckmateItem[] };
export type CheckmateFn = (options: {
  attackProtection: unknown;
}) => Promise<CheckmateResult>;

export function loadCheck(filename: string): CheckmateFn {
  return _require(
    `@auth0/auth0-checkmate/analyzer/lib/attack_protection/${filename}`
  ) as CheckmateFn;
}
