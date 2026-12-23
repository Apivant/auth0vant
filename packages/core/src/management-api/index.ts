// Composition root: assembles the bare request-executing client from client.ts with each
// entity's namespace. This is the only file that needs to know about every entity - client.ts
// stays generic, and each entity directory stays unaware of any entity but itself.

import { createManagementApiClient as createCoreClient } from "./api-client.js";
import type { ManagementApiClient, ManagementApiClientOptions } from "./api-client.js";
import { createClientsNamespace } from "./clients/index.js";
import { createCustomDomainsNamespace } from "./custom-domains/index.js";
import { createResourceServersNamespace } from "./resource-servers/index.js";
import { createClientGrantsNamespace } from "./client-grants/index.js";
import { createEventStreamsNamespace } from "./event-streams/index.js";
import { createConnectionsNamespace } from "./connections/index.js";
import { createFlowVaultConnectionsNamespace } from "./flow-vault-connections/index.js";
import { createFlowsNamespace } from "./flows/index.js";
import { createFormsNamespace } from "./forms/index.js";
import { createBrandingThemesNamespace } from "./branding-themes/index.js";
import { createBrandingNamespace } from "./branding-settings/index.js";
import { createActionModulesNamespace } from "./actions-modules/index.js";
import { createActionsNamespace } from "./actions/index.js";
import { createTriggersNamespace } from "./triggers/index.js";
import { createSettingsNamespace } from "./settings/index.js";
import { createErrorPageNamespace } from "./error-page/index.js";
import { createUniversalLoginTemplateNamespace } from "./universal-login-template/index.js";
import { createEmailTemplatesNamespace } from "./email-templates/index.js";
import { createEmailProviderNamespace } from "./email-provider/index.js";
import { createPhoneTemplatesNamespace } from "./phone-templates/index.js";
import { createPhoneProviderNamespace } from "./phone-provider/index.js";
import { createPromptPartialsNamespace } from "./prompts-partials/index.js";
import { createPromptsCustomTextNamespace } from "./prompts-custom-text/index.js";
import { createPromptsSettingsNamespace } from "./prompts-settings/index.js";
import { createMfaSettingsNamespace } from "./mfa-settings/index.js";
import { createMfaPoliciesNamespace } from "./mfa-policies/index.js";
import { createMfaFactorsNamespace } from "./mfa-factors/index.js";
import { createMfaEmailSettingsNamespace } from "./mfa-email-settings/index.js";
import { createMfaPhoneSettingsNamespace } from "./mfa-phone-settings/index.js";
import { createMfaPhoneMessageTypesNamespace } from "./mfa-phone-message-types/index.js";
import { createMfaPushSelectedProviderNamespace } from "./mfa-push-selected-provider/index.js";
import { createMfaPushApnsProviderNamespace } from "./mfa-push-apns-provider/index.js";
import { createMfaPushSnsProviderNamespace } from "./mfa-push-sns-provider/index.js";
import { createMfaDuoSettingsNamespace } from "./mfa-duo-settings/index.js";
import { createAttackProtectionBotDetectionNamespace } from "./attack-protection-bot-detection/index.js";
import { createAttackProtectionBreachedPasswordDetectionNamespace } from "./attack-protection-breached-password-detection/index.js";
import { createAttackProtectionBruteForceProtectionNamespace } from "./attack-protection-brute-force-protection/index.js";
import { createAttackProtectionCaptchaNamespace } from "./attack-protection-captcha/index.js";
import { createAttackProtectionPhoneProviderProtectionNamespace } from "./attack-protection-phone-provider-protection/index.js";
import { createAttackProtectionSuspiciousIpThrottlingNamespace } from "./attack-protection-suspicious-ip-throttling/index.js";
import { createRiskAssessmentsSettingsNamespace } from "./risk-assessments-settings/index.js";
import { createRiskAssessmentsSettingsNewDeviceNamespace } from "./risk-assessments-settings-new-device/index.js";
import { createRolesNamespace } from "./roles/index.js";

export { ManagementApiError } from "./api-client.js";
export type {
  RequestDescriptor,
  ManagementApiClient,
  ManagementApiClientOptions,
} from "./api-client.js";

export function createManagementApiClient(options: ManagementApiClientOptions) {
  const core: ManagementApiClient = createCoreClient(options);

  // options.scopes becomes every entity method's default `scopes` argument - the one place a
  // caller that doesn't track scopes per call (today, every command built on
  // packages/tenant) still gets real client-side enforcement, for free, as long as
  // whoever builds this client passes its token's actual scopes in.
  return {
    ...core,
    clients: createClientsNamespace(core, options.scopes),
    customDomains: createCustomDomainsNamespace(core, options.scopes),
    resourceServers: createResourceServersNamespace(core, options.scopes),
    clientGrants: createClientGrantsNamespace(core, options.scopes),
    eventStreams: createEventStreamsNamespace(core, options.scopes),
    connections: createConnectionsNamespace(core, options.scopes),
    flowVaultConnections: createFlowVaultConnectionsNamespace(core, options.scopes),
    flows: createFlowsNamespace(core, options.scopes),
    forms: createFormsNamespace(core, options.scopes),
    brandingThemes: createBrandingThemesNamespace(core, options.scopes),
    branding: createBrandingNamespace(core, options.scopes),
    actionModules: createActionModulesNamespace(core, options.scopes),
    actions: createActionsNamespace(core, options.scopes),
    triggers: createTriggersNamespace(core, options.scopes),
    settings: createSettingsNamespace(core, options.scopes),
    errorPage: createErrorPageNamespace(core, options.scopes),
    universalLoginTemplate: createUniversalLoginTemplateNamespace(core, options.scopes),
    emailTemplates: createEmailTemplatesNamespace(core, options.scopes),
    emailProvider: createEmailProviderNamespace(core, options.scopes),
    phoneTemplates: createPhoneTemplatesNamespace(core, options.scopes),
    phoneProvider: createPhoneProviderNamespace(core, options.scopes),
    promptPartials: createPromptPartialsNamespace(core, options.scopes),
    promptsCustomText: createPromptsCustomTextNamespace(core, options.scopes),
    promptsSettings: createPromptsSettingsNamespace(core, options.scopes),
    mfaSettings: createMfaSettingsNamespace(core, options.scopes),
    mfaPolicies: createMfaPoliciesNamespace(core, options.scopes),
    mfaFactors: createMfaFactorsNamespace(core, options.scopes),
    mfaEmailSettings: createMfaEmailSettingsNamespace(core, options.scopes),
    mfaPhoneSettings: createMfaPhoneSettingsNamespace(core, options.scopes),
    mfaPhoneMessageTypes: createMfaPhoneMessageTypesNamespace(core, options.scopes),
    mfaPushSelectedProvider: createMfaPushSelectedProviderNamespace(core, options.scopes),
    mfaPushApnsProvider: createMfaPushApnsProviderNamespace(core, options.scopes),
    mfaPushSnsProvider: createMfaPushSnsProviderNamespace(core, options.scopes),
    mfaDuoSettings: createMfaDuoSettingsNamespace(core, options.scopes),
    attackProtectionBotDetection: createAttackProtectionBotDetectionNamespace(
      core,
      options.scopes
    ),
    attackProtectionBreachedPasswordDetection:
      createAttackProtectionBreachedPasswordDetectionNamespace(core, options.scopes),
    attackProtectionBruteForceProtection:
      createAttackProtectionBruteForceProtectionNamespace(core, options.scopes),
    attackProtectionCaptcha: createAttackProtectionCaptchaNamespace(core, options.scopes),
    attackProtectionPhoneProviderProtection:
      createAttackProtectionPhoneProviderProtectionNamespace(core, options.scopes),
    attackProtectionSuspiciousIpThrottling:
      createAttackProtectionSuspiciousIpThrottlingNamespace(core, options.scopes),
    riskAssessmentsSettings: createRiskAssessmentsSettingsNamespace(core, options.scopes),
    riskAssessmentsSettingsNewDevice: createRiskAssessmentsSettingsNewDeviceNamespace(
      core,
      options.scopes
    ),
    roles: createRolesNamespace(core, options.scopes),
  };
}
