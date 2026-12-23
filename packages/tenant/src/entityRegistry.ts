import process from "node:process";
import {
  createManagementApiClient,
  loadProjectConfig,
} from "auth0vant/packages/core/src/index.js";
import type {
  CreateClientParams,
  UpdateClientParams,
} from "auth0vant/packages/core/src/management-api/clients/index.js";
import type {
  CreateCustomDomainParams,
  UpdateCustomDomainParams,
} from "auth0vant/packages/core/src/management-api/custom-domains/index.js";
import type {
  CreateResourceServerParams,
  UpdateResourceServerParams,
} from "auth0vant/packages/core/src/management-api/resource-servers/index.js";
import type {
  CreateClientGrantParams,
  UpdateClientGrantParams,
} from "auth0vant/packages/core/src/management-api/client-grants/index.js";
import type {
  CreateEventStreamParams,
  UpdateEventStreamParams,
} from "auth0vant/packages/core/src/management-api/event-streams/index.js";
import type {
  CreateConnectionParams,
  UpdateConnectionParams,
} from "auth0vant/packages/core/src/management-api/connections/index.js";
import type {
  CreateRoleParams,
  UpdateRoleParams,
} from "auth0vant/packages/core/src/management-api/roles/index.js";
import {
  createFlowVaultConnectionRecord,
  updateFlowVaultConnectionRecord,
} from "./flowVaultConnectionsEntity.js";
import type {
  CreateFlowParams,
  UpdateFlowParams,
} from "auth0vant/packages/core/src/management-api/flows/index.js";
import type {
  CreateFormParams,
  UpdateFormParams,
} from "auth0vant/packages/core/src/management-api/forms/index.js";
import type {
  CreateActionModuleParams,
  UpdateActionModuleParams,
} from "auth0vant/packages/core/src/management-api/actions-modules/index.js";
import type {
  CreateActionParams,
  UpdateActionParams,
} from "auth0vant/packages/core/src/management-api/actions/index.js";
import type { UpdateSettingsParams } from "auth0vant/packages/core/src/management-api/settings/index.js";
import type { UpdatePromptsSettingsParams } from "auth0vant/packages/core/src/management-api/prompts-settings/index.js";
import type { UpdateErrorPageParams } from "auth0vant/packages/core/src/management-api/error-page/index.js";
import type { UpdateUniversalLoginTemplateParams } from "auth0vant/packages/core/src/management-api/universal-login-template/index.js";
import type {
  CreatePhoneTemplateParams,
  UpdatePhoneTemplateParams,
} from "auth0vant/packages/core/src/management-api/phone-templates/index.js";
import { applyAppUrlsToClient, resolveBaseUrl } from "./clientUrls.js";
import {
  getConnectionRecord,
  listConnectionsByStrategy,
  publishEnabledClients,
} from "./connectionsEntity.js";
import { getRoleRecord, listRoleRecords, publishRolePermissions } from "./rolesEntity.js";
import { resolveActionModuleReferences } from "./resolveActionModuleReferences.js";
import { removeTenantUnwritableFlags } from "./settingsFlagsConfig.js";
import { applyErrorPageMode } from "./errorPageUrlResolver.js";
import { getMfaRecord, listMfaRecords, updateMfaRecord } from "./mfaEntity.js";
import {
  getAttackProtectionRecord,
  listAttackProtectionRecords,
  updateAttackProtectionRecord,
} from "./attackProtectionEntity.js";
import {
  getRiskAssessmentsRecord,
  listRiskAssessmentsRecords,
  updateRiskAssessmentsRecord,
} from "./riskAssessmentsEntity.js";
import {
  getBrandingRecord,
  listBrandingRecords,
  updateBrandingRecord,
} from "./brandingEntity.js";
import {
  getEmailTemplateRecord,
  listEmailTemplateRecords,
  updateEmailTemplateRecord,
} from "./emailTemplatesEntity.js";
import { updateEmailProviderRecord } from "./emailProviderEntity.js";
import {
  deletePhoneProviderRecord,
  getPhoneProviderRecord,
  updatePhoneProviderRecord,
} from "./phoneProviderEntity.js";
import {
  getPromptPartialsRecord,
  listPromptPartialsRecords,
  updatePromptPartialsRecord,
} from "./promptPartialsEntity.js";
import {
  getPromptsTextRecord,
  listPromptsTextRecords,
  updatePromptsTextRecord,
} from "./promptsTextEntity.js";
import {
  getTriggerRecord,
  listTriggerRecords,
  updateTriggerRecord,
} from "./triggersEntity.js";
import type { Auth0Client } from "auth0vant/packages/app/src/types.js";

export type Auth0ManagementApiClient = ReturnType<typeof createManagementApiClient>;

// One entry per entity module actually implemented under
// packages/core/src/management-api/ - "pull --all" is exactly this list, so a new entity becomes
// pullable by adding one entry here once its management-api module exists, nothing else.
export interface EntityDefinition {
  // Matches both the --entity flag value and the tenant directory name this entity's files live
  // under (e.g. tenants/<tenant>/clients/*.json).
  name: string;
  // Human-friendly name shown wherever entities are listed (select prompts, etc.) - see
  // entityLabel() below for the "<displayName> (<name>)" format every such listing uses, and
  // sortEntitiesByDisplayName() for the alphabetical order they're shown in. Doesn't have to match
  // `name` in casing/wording - e.g. "Applications" for "clients", matching the Auth0 dashboard's
  // own terminology rather than the API's object name.
  displayName: string;
  // Optional: true for a tenant-wide singleton with no id and no list/create/delete, just a
  // get/update pair against one fixed resource (e.g. "settings" - tenant settings). Required
  // unless isSingleton is true - list/create/delete/identifierField below are all meaningless for
  // one and are never called by pull/push/delete/clone/watch when it's set. get/update still get
  // called the same way as any other entity (see each's own signature below) - a singleton's own
  // closures simply ignore the id argument they're still passed, rather than every generic call
  // site needing two different call shapes.
  isSingleton?: boolean;
  list?(api: Auth0ManagementApiClient): Promise<Record<string, unknown>[]>;
  get(api: Auth0ManagementApiClient, id: string): Promise<Record<string, unknown>>;
  // Creates a brand-new record (a local file with no identifierField yet) - what `import` uses.
  // Never called for a singleton - it always exists, there's nothing to import.
  create?(
    api: Auth0ManagementApiClient,
    body: Record<string, unknown>
  ): Promise<Record<string, unknown>>;
  // Updates a record that already has an identifierField - what a regular `push` uses. For a
  // singleton, every local record is treated as "already existing" (see pushEntity.ts's
  // isExistingRecord), so this is the only write path ever used. Optional for an entity that's
  // deliberately pull-only for now (a future one might stage its write side separately, the way
  // "mfa" did at first - see mfaEntity.ts) - pushEntity.ts asserts clearly before ever calling it,
  // rather than this being callable-but-broken.
  update?(
    api: Auth0ManagementApiClient,
    id: string,
    body: Record<string, unknown>
  ): Promise<Record<string, unknown>>;
  // Permanently removes a record from the tenant - what `delete` uses. Optional for a singleton
  // without a real DELETE endpoint (most - see delete.ts's own `--entity`/`--all` singleton
  // exclusion, which stays unconditional regardless of this field - there's no list() to
  // orphan-scan against either way) and for an entity with no DELETE endpoint at all (see
  // deleteByBlanking below) - mfa/prompts-partials are both non-singleton collections with
  // neither. A singleton that does define this (email-provider, the first of these) still only
  // ever gets it called via `--file` (deleteEntity.ts's own deleteSingleFile) - always passed `""`
  // for `id`, the same placeholder a singleton's get/update already ignore.
  delete?(api: Auth0ManagementApiClient, id: string): Promise<void>;
  // Optional: for an entity with no DELETE endpoint - the Management API models "nothing
  // configured" as empty/blank content instead (prompts-partials: clearing a prompt's partials is
  // just pushing `{}`). deleteEntity.ts/delete.ts call this in delete()'s place whenever delete
  // itself is undefined - canDeleteEntity (deleteEntity.ts) treats having either one as "this
  // entity supports delete," so an entity with neither (mfa, today) is excluded from delete's
  // orphan-scan modes the same way a singleton already is, and --file falls back to removing only
  // the local file for one. Mutually exclusive with delete in practice - an entity either has a
  // real endpoint or doesn't - though nothing enforces that explicitly.
  deleteByBlanking?(api: Auth0ManagementApiClient, id: string): Promise<void>;
  // Optional: a last-second transform of the record right before `update` is called with it, for
  // a push only (never create/import) - lets an entity apply tenant-local config (e.g.
  // .auth0vant.json, see settingsFlagsConfig.ts) without every entity's update() needing a
  // tenantDir parameter it would otherwise never use.
  beforeUpdate?(
    tenantDir: string,
    record: Record<string, unknown>
  ): Record<string, unknown>;
  // Optional: resolves cross-entity references in a record against the live tenant, right before
  // `create` or `update` is called with it - for both push and import, unlike beforeUpdate above
  // (push-only, synchronous, no API access). Actions' modules[] entries store only
  // { module_name, module_version_number? } locally, never module_id/module_version_id - see
  // resolveActionModuleReferences.ts and packages/core/src/management-api/actions/exportFields.ts
  // - so this looks each one up against the live tenant and returns the record with those ids
  // resolved (and module_version_number filled in with the module's latest published version,
  // when it was omitted). Only "actions" defines this today; every other entity's record passes
  // through pushSingleFile/importSingleFile unchanged.
  resolveReferences?(
    api: Auth0ManagementApiClient,
    record: Record<string, unknown>
  ): Promise<Record<string, unknown>>;
  // Optional: given a record immediately after `create`, returns it with any additional
  // local-only logic applied (e.g. patching a client's callback/logout/origin URLs based on its
  // app_type). `import` redeploys the result via `update` whenever this is defined, so no entity
  // module needs to redeploy itself.
  afterCreate?(record: Record<string, unknown>): Record<string, unknown>;
  // The field on a record that addresses it for a single `get`/`update` - also what --file pull
  // and push read back out of the file already on disk, and what `import` checks for to decide
  // whether a local file is new. Only optional for a singleton, which has no identifier at all.
  identifierField?: string;
  // Optional: the field a cross-reference marker (crossReferenceMarkers.ts, e.g.
  // "$$forms:My Form$$") matches against on *this* entity's own records, when it's the entity
  // being pointed at - defaults to identifierField when unset. Most entities are never referenced
  // this way and leave it unset; "forms"/"flows"/"flow-vault-connections" set it to "name", since
  // nothing else in this project ever names one of these by id (a human - or a template - always
  // knows it by name; see forms.ts's/flows.ts's own flow_id/connection_id resolution).
  referenceMatchField?: string;
  // Optional: names a field (e.g. "code" for actions/action-modules) whose value is real inline
  // source from the Management API, but lives on disk as its own sidecar file next to
  // metadata.json instead of inline - metadata.json itself needs no property for this at all; the
  // sidecar file's presence (derived purely from entity.name/baseFileName) is the only signal -
  // see localEntityFiles.ts's writeEntityRecord/readEntityRecord for where this is actually
  // handled. Every other part of pull/push/import stays unaware this field is ever anything but a
  // plain string.
  codeField?: string;
  // Optional: the sidecar file's extension, including the dot. Only meaningful alongside
  // codeField or nestedCodeFields - ignored otherwise. Defaults to ".js" (actions/action-modules'
  // "code.js"); a Liquid-templated entity (branding-ulp, prompts-partials) sets
  // ".liquid" instead.
  codeFileExtension?: string;
  // Optional: overrides the sidecar file's own base name (before codeFileExtension) - only
  // meaningful alongside codeField, defaults to codeField itself when omitted (every entity but
  // "pages" leaves this unset, so its sidecar is named after the literal API field it holds - e.g.
  // actions' "code.js", branding-ulp's "body.liquid"). "pages" sets this to "error-page" instead,
  // so its sidecar reads as "error-page.liquid" rather than "html.liquid" - the on-disk file name
  // and the API field name (still "html", read/written as record.html) are deliberately allowed
  // to differ, same "allowed to differ" precedent custom-domains/grants already set for api.*
  // binding names vs. entity.name.
  codeSidecarBaseName?: string;
  // Optional: true when every field but identifierField holds a nested tree of real inline
  // source, several levels deep, rather than the one flat string codeField handles - set for
  // prompts-partials, where a single record can carry several independent Liquid strings (one per
  // screen/insertion-point). Each string leaf is written to/read from its own sidecar file under
  // <entity.name>/<baseFileName>/, named by its own path through the record (e.g.
  // "login/form-content-end.liquid") - see localEntityFiles.ts's writeNestedCodeFields/
  // readNestedCodeFieldsTree. Mutually exclusive with codeField.
  nestedCodeFields?: boolean;
  // Optional: a dotted path (e.g. ["options", "customScripts"]) to a sub-object whose own
  // string-valued entries are each real inline source - one file per entry - while every other
  // field in the record stays ordinary, flat JSON. Set for "database-connections"
  // (options.customScripts: get_user/create/verify/login/change_password/delete/change_email/
  // change_username/change_phone_number). Differs from both codeField (the whole field is one
  // string) and nestedCodeFields (the *entire* record, recursively, is nothing but inline source,
  // with no stored path breadcrumbs) - this is for a record that's mostly ordinary config plus one
  // named map of code strings. Written out as sibling sidecar files next to metadata.json
  // (<entity.name>/<baseFileName>/<key><codeFileExtension>), with an explicit, record-directory-
  // relative path ("./<key><ext>") stored back in the sub-object's own place - matching
  // auth0-deploy-cli's own databases.ts customScripts convention exactly (a path relative to the
  // connection's own folder, not tenantDir), which is also what
  // validate/entity-handlers/databases/index.ts's pre-existing runValidate.ts branch already
  // expects to read back (built before this entity existed). See localEntityFiles.ts's
  // writeCodeMapFields/readCodeMapFields. Mutually exclusive with codeField/nestedCodeFields.
  codeMapPath?: readonly string[];
  // Optional: true when a record carries a `secrets[]` array whose `value` is write-only - the
  // Management API echoes back `{ name, updated_at }` on create/update, never `value`. Set for
  // actions/action-modules so pushEntity.ts's restoreSecretsValues knows to re-merge each local
  // `value`/##NAME## placeholder back into that response before it's written to disk, instead of
  // letting the API's echo silently drop it - see secretsMerge.ts.
  hasSecrets?: boolean;
  // Optional: called after a successful create/update with the local record just written (pre-
  // remask), when that record signals a publish/deploy intent - action-modules'
  // `all_changes_published: true`, actions' `all_changes_deployed: true`. Both reuse the real,
  // read-only field the Management API itself returns (rather than a locally-invented one) for the
  // write-side intent too, so a local file's shape never diverges from what a plain pull produces -
  // edit that field to `true` locally to request a publish/deploy on the next push. Fires the
  // corresponding one-off API call (publishVersion/deploy) and returns its raw response, or
  // undefined when the flag isn't set (nothing to do). Mirrors auth0-deploy-cli's
  // actionModules.ts/actions.ts processChanges step, folded into the per-record push itself instead
  // of a separate end-of-batch pass - see pushEntity.ts's pushSingleFile/importSingleFile for the
  // call site, and fetchLatestRecord there for how the field's real value gets written back
  // afterward (success or failure) instead of staying a stale pre-publish snapshot. `context.isImport`
  // (true from importSingleFile, false from pushSingleFile) is passed through for any entity that
  // wants to branch on it, though none currently do - "actions" used to (deploying unconditionally
  // on a brand-new Action's first import, regardless of the flag's own value, confirmed with the
  // user 2026-12-23), superseded 2026-12-2X in favor of push.ts's own confirmActionDeployment
  // prompt setting the flag itself before import runs - see that entity's own comment. The flag
  // comes back `true` afterward for free either way: deploying then re-fetching (fetchLatestRecord,
  // above) picks up whatever the live API now reports, same as any other publish.
  publishAfterWrite?(
    api: Auth0ManagementApiClient,
    id: string,
    record: Record<string, unknown>,
    context: { isImport: boolean }
  ): Promise<Record<string, unknown> | undefined>;
  // Optional: array fields holding values tied to the source record's own identity (e.g. a
  // client's callback/logout/origin URLs, which embed its client_id and this project's local dev
  // app URLs) - cleared to [] by `clone` instead of carrying over stale values that point at the
  // wrong client/tenant. A field the record never had to begin with (e.g. a non_interactive
  // client's callbacks) is left alone rather than introduced. afterCreate (above) refills these
  // with the new client's own correct values right after import, so clone only needs to clear
  // them, not repopulate them.
  clearArraysOnClone?: readonly string[];
  // What a record's local filename (without the .json extension) is based on the first time it's
  // written locally. Never re-run once a file exists for that record - see writeEntityRecord.
  fileName(record: Record<string, unknown>): string;
}

// Only "grants" needs this - every other entity's own name/domain/id is already filesystem-safe
// in practice. A grant has no name of its own, and fileName() is synchronous with no API access
// (see its own doc comment above), so there's no way to look up the client/resource server's
// friendly name the way auth0-deploy-cli's own dump() does (it pages through both first) - this
// falls back to the grant's own client_id/audience instead, replacing whatever a URL's "/"/":"
// would otherwise break a file path with "-".
function sanitizeForFileName(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
}

export const ENTITY_REGISTRY: EntityDefinition[] = [
  {
    name: "clients",
    displayName: "Applications",
    list: (api) => api.clients.list(),
    get: (api, id) => api.clients.get(id),
    create: (api, body) => api.clients.create(body as CreateClientParams),
    update: (api, id, body) => api.clients.update(id, body as UpdateClientParams),
    delete: (api, id) => api.clients.delete(id),
    afterCreate: (record) => {
      const client = record as Auth0Client;
      const { localAppPort, deployedAppBaseUrl } = loadProjectConfig(process.cwd());
      const withLocalUrls = applyAppUrlsToClient(
        client,
        resolveBaseUrl(process.env, localAppPort)
      );
      return deployedAppBaseUrl
        ? applyAppUrlsToClient(withLocalUrls, deployedAppBaseUrl)
        : withLocalUrls;
    },
    identifierField: "client_id",
    // Set for the first time 2026-12-18, for grants.ts's/requirements.ts's own cross-reference
    // marker ("$$clients:My App$$") - a grant naming a not-yet-imported sibling client has nothing
    // else to match it by. Known limitation, accepted rather than solved here (see plan 015): a
    // client's own `name` isn't guaranteed unique in Auth0 the way a Form's/Flow's effectively is
    // in this project's own usage - resolveCrossReferences.ts picks the first live match, so an
    // ambiguous name could resolve to the wrong client. Low risk for the cases this is built for
    // (a client this same run just created), not yet guarded against for a hand-authored one.
    referenceMatchField: "name",
    clearArraysOnClone: [
      "callbacks",
      "allowed_logout_urls",
      "allowed_origins",
      "web_origins",
    ],
    fileName: (record) => String(record.name),
  },
  {
    name: "custom-domains",
    displayName: "Custom Domains",
    // Cast goes through `unknown` first - CustomDomain/CreateCustomDomainRequestContent/
    // UpdateCustomDomainRequestContent have required fields and no catch-all index signature
    // (unlike CreateClientParams), so TS won't allow a direct Record<string, unknown> cast. Same
    // reasoning as action-modules/actions above.
    list: (api) =>
      api.customDomains.list() as unknown as Promise<Record<string, unknown>[]>,
    get: (api, id) =>
      api.customDomains.get(id) as unknown as Promise<Record<string, unknown>>,
    create: (api, body) =>
      api.customDomains.create(
        body as unknown as CreateCustomDomainParams
      ) as unknown as Promise<Record<string, unknown>>,
    update: (api, id, body) =>
      api.customDomains.update(
        id,
        body as unknown as UpdateCustomDomainParams
      ) as unknown as Promise<Record<string, unknown>>,
    delete: (api, id) => api.customDomains.delete(id),
    // Mirrors auth0-deploy-cli's own processChanges step for this entity: a local record marking
    // itself `is_default: true` makes it the tenant's default custom domain, via the separate
    // /custom-domains/default endpoint - setDefault, not create/update, is what the API actually
    // uses to represent that. Fires on every push/import where the flag is set, regardless of
    // whether this push changed anything else about the record.
    publishAfterWrite: async (api, id, record) => {
      if (record.is_default !== true) return undefined;
      return (await api.customDomains.setDefault({
        domain: String(record.domain),
      })) as unknown as Record<string, unknown>;
    },
    identifierField: "custom_domain_id",
    fileName: (record) => String(record.domain),
  },
  {
    name: "resource-servers",
    displayName: "APIs",
    // Cast goes through `unknown` first - same reasoning as custom-domains above:
    // CreateResourceServerRequestContent has a required field and no catch-all index signature.
    list: (api) =>
      api.resourceServers.list() as unknown as Promise<Record<string, unknown>[]>,
    get: (api, id) =>
      api.resourceServers.get(id) as unknown as Promise<Record<string, unknown>>,
    create: (api, body) =>
      api.resourceServers.create(
        body as unknown as CreateResourceServerParams
      ) as unknown as Promise<Record<string, unknown>>,
    update: (api, id, body) =>
      api.resourceServers.update(
        id,
        body as unknown as UpdateResourceServerParams
      ) as unknown as Promise<Record<string, unknown>>,
    // is_system records (the built-in Management API/My Account API, and any other Auth0-
    // provisioned API) refuse create/delete and restrict update's own fields - all handled inside
    // management-api/resource-servers/ itself (see that module's README), not here. This entity's
    // closures are a plain passthrough; the guardrail isn't duplicated at this layer.
    delete: (api, id) => api.resourceServers.delete(id),
    identifierField: "id",
    fileName: (record) => String(record.name),
  },
  {
    name: "grants",
    displayName: "Client Grants",
    // Named after the local directory this project already groups these under (established by
    // generate/entity-handlers/grants.ts and packages/app/src/readGrants.ts, both of which pre-
    // date this entry), not the real API resource (clientGrants/`/client-grants`) the core module
    // wraps - same "allowed to differ" pattern as `custom-domains` reusing `api.customDomains`.
    list: (api) =>
      api.clientGrants.list() as unknown as Promise<Record<string, unknown>[]>,
    get: (api, id) =>
      api.clientGrants.get(id) as unknown as Promise<Record<string, unknown>>,
    create: (api, body) =>
      api.clientGrants.create(
        body as unknown as CreateClientGrantParams
      ) as unknown as Promise<Record<string, unknown>>,
    update: (api, id, body) =>
      api.clientGrants.update(
        id,
        body as unknown as UpdateClientGrantParams
      ) as unknown as Promise<Record<string, unknown>>,
    delete: (api, id) => api.clientGrants.delete(id),
    identifierField: "id",
    // A grant has no name of its own - client_id/audience are already real ids/identifiers in
    // this project's own local files (see management-api/client-grants/README.md's own note), not
    // deploy-cli's human-readable-name convention, so this is the best a synchronous fileName()
    // can do without an extra lookup against clients/resource-servers. Only exercised when a
    // grant is pulled for the first time with no local file yet - generate's own handler
    // (generate/entity-handlers/grants.ts) picks its own, friendlier filename up front and that
    // name is never revisited (see fileName's own doc comment above).
    fileName: (record) =>
      `${sanitizeForFileName(String(record.audience))}-${sanitizeForFileName(
        String(record.client_id ?? record.default_for)
      )}`,
  },
  {
    name: "roles",
    displayName: "Roles",
    // A role's own `permissions` is merged in from the dedicated /roles/{id}/permissions
    // endpoint, never a plain field on the role resource itself (there isn't one - see
    // rolesEntity.ts's own getRoleRecord). create/update below never send it either (stripped in
    // create-role.ts/update-role.ts) - publishAfterWrite is the one place it actually gets synced
    // to the tenant, same shape as "connections"' own enabled_clients just below.
    list: (api) => listRoleRecords(api),
    get: (api, id) => getRoleRecord(api, id),
    create: (api, body) =>
      api.roles.create(body as unknown as CreateRoleParams) as unknown as Promise<
        Record<string, unknown>
      >,
    update: (api, id, body) =>
      api.roles.update(id, body as unknown as UpdateRoleParams) as unknown as Promise<
        Record<string, unknown>
      >,
    delete: (api, id) => api.roles.delete(id),
    publishAfterWrite: (api, id, record) => publishRolePermissions(api, id, record),
    identifierField: "id",
    fileName: (record) => String(record.name),
  },
  {
    // Shares one underlying resource (and one management-api module,
    // management-api/connections/) with "database-connections" below - split by strategy so each
    // gets its own local directory/file shape, matching auth0-deploy-cli's own
    // connections.ts/databases.ts split. See management-api/connections/README.md and
    // agents/plans/024 Add connections entity.md for why.
    name: "connections",
    displayName: "Connections",
    list: (api) => listConnectionsByStrategy(api, (strategy) => strategy !== "auth0"),
    get: (api, id) => getConnectionRecord(api, id),
    // Cast goes through `unknown` first - CreateConnectionRequestContent/
    // UpdateConnectionRequestContent have no catch-all index signature, so TS won't allow a
    // direct Record<string, unknown> cast. Same reasoning as custom-domains/resource-servers
    // above.
    create: (api, body) =>
      api.connections.create(
        body as unknown as CreateConnectionParams
      ) as unknown as Promise<Record<string, unknown>>,
    update: (api, id, body) =>
      api.connections.update(
        id,
        body as unknown as UpdateConnectionParams
      ) as unknown as Promise<Record<string, unknown>>,
    delete: (api, id) => api.connections.delete(id),
    // enabled_clients is handled exclusively through the dedicated, non-deprecated
    // /connections/{id}/clients endpoint (see connectionsEntity.ts's publishEnabledClients) -
    // create/update above never send it (stripped in create-connection.ts/update-connection.ts),
    // so this is the one place it actually gets synced to the tenant.
    publishAfterWrite: (api, id, record) => publishEnabledClients(api, id, record),
    identifierField: "id",
    // A connection's name is already filesystem-safe - the API itself only allows alphanumerics
    // and "-" (confirmed against CreateConnectionRequestContent's own doc comment), same as
    // clients' own fileName.
    fileName: (record) => String(record.name),
  },
  {
    // The other half of the "connections" split above - strategy: "auth0" only. Its own local
    // directory/file shape (database.json... now metadata.json, see runValidate.ts's own history -
    // plus one sidecar .js file per configured custom script) matches what
    // validate/entity-handlers/databases/index.ts's pre-existing runValidate.ts branch already
    // expects, built ahead of this entity existing. See management-api/connections/README.md and
    // agents/plans/024 Add connections entity.md for why this is a separate entity rather than one
    // "connections" entity branching internally by strategy.
    name: "database-connections",
    displayName: "Database Connections",
    list: (api) => listConnectionsByStrategy(api, (strategy) => strategy === "auth0"),
    get: (api, id) => getConnectionRecord(api, id),
    create: (api, body) =>
      api.connections.create(
        body as unknown as CreateConnectionParams
      ) as unknown as Promise<Record<string, unknown>>,
    update: (api, id, body) =>
      api.connections.update(
        id,
        body as unknown as UpdateConnectionParams
      ) as unknown as Promise<Record<string, unknown>>,
    delete: (api, id) => api.connections.delete(id),
    // See "connections"' own comment above - same reasoning, same dedicated endpoint.
    publishAfterWrite: (api, id, record) => publishEnabledClients(api, id, record),
    identifierField: "id",
    // options.customScripts holds real inline source (get_user/create/verify/login/
    // change_password/delete/change_email/change_username/change_phone_number) - see
    // entityRegistry.ts's own codeMapPath doc comment and localEntityFiles.ts's
    // writeCodeMapFields/readCodeMapFields.
    codeMapPath: ["options", "customScripts"],
    fileName: (record) => String(record.name),
  },
  {
    name: "action-modules",
    displayName: "Action Modules",
    list: (api) => api.actionModules.list(),
    get: (api, id) => api.actionModules.get(id),
    // Cast goes through `unknown` first - CreateActionModuleRequestContent/
    // UpdateActionModuleRequestContent have required fields and no catch-all index signature, so
    // (unlike CreateClientParams) TS won't allow a direct Record<string, unknown> cast. Same
    // reasoning as management-api/actions-modules' own request builders.
    create: (api, body) =>
      api.actionModules.create(body as unknown as CreateActionModuleParams),
    update: (api, id, body) =>
      api.actionModules.update(id, body as unknown as UpdateActionModuleParams),
    delete: (api, id) => api.actionModules.delete(id),
    publishAfterWrite: async (api, id, record) => {
      if (record.all_changes_published !== true) return undefined;
      return (await api.actionModules.publishVersion(id)) as unknown as Record<
        string,
        unknown
      >;
    },
    identifierField: "id",
    codeField: "code",
    hasSecrets: true,
    fileName: (record) => String(record.name),
  },
  {
    name: "settings",
    displayName: "Tenant Settings",
    isSingleton: true,
    get: (api) => api.settings.get(),
    update: (api, _id, body) => api.settings.update(body as UpdateSettingsParams),
    beforeUpdate: (tenantDir, record) => removeTenantUnwritableFlags(tenantDir, record),
    // Always the same file - there's only ever one record, and no record field to derive a name
    // from (unlike clients/actions/action-modules, which use their own `name`).
    fileName: () => "settings",
  },
  {
    // error_page is a sub-object of the tenant settings singleton, not its own API resource -
    // api.errorPage wraps GET/PATCH /tenants/settings scoped to just that key (see
    // management-api/error-page/), bypassing api.settings' own get()/update(), which always
    // strips error_page (settings/exportFields.ts). Named "pages" (not "error-page") to match the
    // directory/entity name validate/runValidate.ts already ships checks under - see this
    // directory's own README for why.
    name: "pages",
    displayName: "Error Page",
    isSingleton: true,
    // Cast goes through `unknown` first - TenantSettingsErrorPage has no catch-all index
    // signature (unlike CreateClientParams), so TS won't allow a direct Record<string, unknown>
    // cast. Same reasoning as action-modules/actions/custom-domains above.
    get: (api) => api.errorPage.get() as unknown as Promise<Record<string, unknown>>,
    update: (api, _id, body) =>
      api.errorPage.update(
        body as unknown as UpdateErrorPageParams
      ) as unknown as Promise<Record<string, unknown>>,
    // Resolves which of html/url actually gets pushed - see errorPageUrlResolver.ts's own
    // comments for the full reasoning (mode is signaled purely by whether the html sidecar file
    // exists, no separate "mode" field; url mode always recomputes error_page.url fresh from this
    // project's own deployed_app_base_url rather than trusting whatever's on disk).
    beforeUpdate: (tenantDir, record) => applyErrorPageMode(tenantDir, record),
    // The Liquid/HTML template is real inline source, same reasoning as branding-ulp's own
    // "body" - too large and too markup-like to want reviewing as a JSON string. The record
    // property stays "html" (the real error_page.html API field, read/written by
    // errorPageUrlResolver.ts/api.errorPage as record.html), but the sidecar file itself is named
    // "error-page.liquid", not "html.liquid" - see codeSidecarBaseName's own doc comment above.
    codeField: "html",
    codeFileExtension: ".liquid",
    codeSidecarBaseName: "error-page",
    // Always the same file - there's only ever one record, matching settings' own convention.
    fileName: () => "error-page",
  },
  {
    // Named after the local directory this project groups it under ("branding"-adjacent, see
    // AGENTS.md discussion), not the core management-api module it wraps
    // (management-api/universal-login-template/, named after the real API endpoint path instead -
    // the two are allowed to differ, same as "custom-domains" reusing api.customDomains without
    // renaming that module too).
    name: "branding-ulp",
    displayName: "Universal Login Template",
    isSingleton: true,
    get: (api) => api.universalLoginTemplate.get(),
    update: (api, _id, body) =>
      api.universalLoginTemplate.update(
        body as unknown as UpdateUniversalLoginTemplateParams
      ),
    // A real DELETE endpoint - same shape as email-provider's own real delete() (confirmed against
    // the openapi reference, 2026-12-16). Still only ever reachable via `--file`
    // (deleteEntity.ts's deleteSingleFile) - there's no list() to orphan-scan against either way.
    delete: (api) => api.universalLoginTemplate.delete(),
    // The template body is real Liquid/HTML source, same reasoning as actions/action-modules'
    // own "code" - too large and too markup-like to want reviewing as a JSON string.
    codeField: "body",
    codeFileExtension: ".liquid",
    // Always the same file - there's only ever one record, matching settings' own convention.
    fileName: () => "template",
  },
  {
    name: "email-templates",
    displayName: "Email Templates",
    list: (api) => listEmailTemplateRecords(api),
    get: (api, id) => getEmailTemplateRecord(api, id),
    update: (api, id, body) => updateEmailTemplateRecord(api, id, body),
    // No create() - a push never reaches entity.create directly (see emailTemplatesEntity.ts's own
    // comment on updateEmailTemplateRecord: a local file always already has "template" set, so
    // isExistingRecord always routes here, and this function itself falls back to the real create
    // endpoint on a 404). There's also no DELETE endpoint - "removing" a template is pushing blank
    // content instead, same deleteByBlanking pattern as prompts-partials just below.
    deleteByBlanking: async (api, id) => {
      await updateEmailTemplateRecord(api, id, { template: id });
    },
    // The real API field, not synthetic - GetEmailTemplateResponseContent already carries
    // "template" (unlike prompts-partials/mfa's own made-up "id").
    identifierField: "template",
    // The body is real Liquid/HTML source, same reasoning as branding-ulp's own "body" above.
    codeField: "body",
    codeFileExtension: ".liquid",
    fileName: (record) => String(record.template),
  },
  {
    name: "email-provider",
    displayName: "Email Provider",
    isSingleton: true,
    get: (api) => api.emailProvider.get(),
    update: (api, _id, body) => updateEmailProviderRecord(api, body),
    // A real DELETE endpoint - unlike every other singleton here (confirmed via the installed
    // SDK's own client.emails.provider.delete(), not auth0-deploy-cli's comment claiming
    // otherwise - see management-api/email-provider/README.md). Still only ever reachable via
    // `--file` (deleteEntity.ts's deleteSingleFile) - confirmed with the user 2026-12-16 that
    // --entity/--all orphan-scanning stays excluded for every singleton regardless, same as
    // before, since there's still no list() to scan against.
    delete: (api) => api.emailProvider.delete(),
    // No create() - a push never reaches entity.create directly (updateEmailProviderRecord
    // itself falls back to the real create endpoint on a 404, same reasoning as
    // emailTemplatesEntity.ts's own updateEmailTemplateRecord).
    // Always the same file - there's only ever one record, matching settings'/branding-ulp's own
    // convention.
    fileName: () => "provider",
  },
  {
    // /branding/phone/templates - a genuinely different, full-CRUD resource from the older
    // guardian/factors/phone/templates surface (confirmed with the user 2026-12-16; see
    // management-api/phone-templates/README.md's own "Not the Guardian/MFA phone sub-resource"
    // section). A real collection, unlike email-templates - real list()/id, no fixed-name
    // synthesis or inverse update-then-create dance needed.
    name: "phone-templates",
    displayName: "Phone Templates",
    list: (api) =>
      api.phoneTemplates.list() as unknown as Promise<Record<string, unknown>[]>,
    get: (api, id) => api.phoneTemplates.get(id),
    create: (api, body) =>
      api.phoneTemplates.create(body as unknown as CreatePhoneTemplateParams),
    update: (api, id, body) =>
      api.phoneTemplates.update(id, body as unknown as UpdatePhoneTemplateParams),
    delete: (api, id) => api.phoneTemplates.delete(id),
    identifierField: "id",
    // `type` (one of the fixed otp_verify/otp_enroll/change_password/blocked_account/
    // password_breach values), not the real "id" - more human-readable, and in practice Auth0
    // only allows one template per type per tenant anyway (see this entity's own README).
    fileName: (record) => String(record.type),
  },
  {
    // /branding/phone/providers - same "real collection, modeled as a singleton anyway" shape as
    // email-provider, but list()-based rather than a fixed path (see
    // management-api/phone-provider/README.md and phoneProviderEntity.ts). Auth0 only allows one
    // phone provider per tenant in practice (confirmed via auth0-deploy-cli's own
    // PhoneProviderHandler, which warns if more).
    name: "phone-provider",
    displayName: "Phone Provider",
    isSingleton: true,
    get: (api) => getPhoneProviderRecord(api),
    update: (api, _id, body) => updatePhoneProviderRecord(api, body),
    // A real DELETE endpoint - same exception as email-provider (confirmed with the user
    // 2026-12-16, same reasoning applied again here). Still only ever reachable via `--file`
    // (deleteEntity.ts's deleteSingleFile) - --entity/--all orphan-scanning stays excluded for
    // every singleton regardless, same as before.
    delete: (api) => deletePhoneProviderRecord(api),
    // No create() - a push never reaches entity.create directly (updatePhoneProviderRecord
    // itself calls the real create endpoint when list() comes back empty, same reasoning as
    // emailProviderEntity.ts's own updateEmailProviderRecord).
    // Always the same file - there's only ever one record, matching email-provider's own
    // convention.
    fileName: () => "provider",
  },
  {
    name: "branding",
    displayName: "Branding",
    // Groups two independent Management API resources (branding settings, the theme) under one
    // local directory - neither has a meaningful id of its own, so each gets a synthetic one, same
    // pattern as "mfa" just below for Guardian/MFA's own disparate sub-resources. See
    // brandingEntity.ts.
    list: (api) => listBrandingRecords(api),
    get: (api, id) => getBrandingRecord(api, id),
    update: (api, id, body) => updateBrandingRecord(api, id, body),
    // No create()/delete() - "settings" always exists (nothing to create/delete), and "theme"
    // goes through updateBrandingRecord's own get-or-create branching on every update instead (see
    // brandingThemeEntity.ts); deleting a theme would mean new, singleton-specific delete handling
    // out of scope here, same reasoning as "branding-ulp" above.
    identifierField: "id",
    fileName: (record) => String(record.id),
  },
  {
    name: "mfa",
    displayName: "MFA/Guardian",
    list: (api) => listMfaRecords(api),
    get: (api, id) => getMfaRecord(api, id),
    update: (api, id, body) => updateMfaRecord(api, id, body),
    // Synthetic - see mfaEntity.ts's own comment for why these sub-resources need an id of their
    // own at all.
    identifierField: "id",
    fileName: (record) => String(record.id),
  },
  {
    name: "attack-protection",
    displayName: "Attack Protection",
    // Six independent GET/PATCH sub-resources with no id of their own - same pattern as "mfa"
    // just above (see attackProtectionEntity.ts). Matches the entity name/file naming
    // `validate`'s own pre-existing attack-protection checks already expect (see
    // validate/entity-handlers/attackProtection/), so pull/push and validate point at the same
    // files with no translation layer.
    list: (api) => listAttackProtectionRecords(api),
    get: (api, id) => getAttackProtectionRecord(api, id),
    update: (api, id, body) => updateAttackProtectionRecord(api, id, body),
    identifierField: "id",
    fileName: (record) => String(record.id),
  },
  {
    name: "risk-assessments",
    displayName: "Risk Assessments",
    // Two independent GET/PATCH sub-resources with no id of their own - same pattern as
    // "attack-protection" just above, and the same scope family (see riskAssessmentsEntity.ts).
    list: (api) => listRiskAssessmentsRecords(api),
    get: (api, id) => getRiskAssessmentsRecord(api, id),
    update: (api, id, body) => updateRiskAssessmentsRecord(api, id, body),
    identifierField: "id",
    fileName: (record) => String(record.id),
  },
  {
    name: "prompts-partials",
    displayName: "Prompts - Partials",
    list: (api) => listPromptPartialsRecords(api),
    get: (api, id) => getPromptPartialsRecord(api, id),
    update: (api, id, body) => updatePromptPartialsRecord(api, id, body),
    // There's no DELETE endpoint for a prompt's partials - "removing" one is pushing blank content
    // instead, same as clearing it by hand would be (see this entity's own decisions in
    // "009 Add universal login template and partials.md"). Reuses update() with an empty body
    // rather than a separate request builder - updatePromptPartialsRecord already strips the
    // synthetic id and sends whatever's left straight through to api.promptPartials.set().
    deleteByBlanking: async (api, id) => {
      await updatePromptPartialsRecord(api, id, {});
    },
    // Synthetic, same reasoning as "mfa" above - /prompts/{prompt}/partials has no id of its own,
    // just a fixed prompt name in the path.
    identifierField: "id",
    // Each screen's insertion points are real Liquid source - too large and too markup-like to
    // want reviewing as JSON strings, same reasoning as branding-ulp's own "body". A
    // single record can carry several of these (one per screen/insertion-point), not just one -
    // see promptPartialsEntity.ts's own notes.
    nestedCodeFields: true,
    codeFileExtension: ".liquid",
    fileName: (record) => String(record.id),
  },
  {
    name: "triggers",
    displayName: "Action Triggers",
    // One file per trigger id the Management API currently supports (minus the two bound through
    // other entities entirely - see triggersEntity.ts/reconcileTriggerBindings.ts's own
    // EXCLUDED_TRIGGER_IDS), each holding that trigger's live, ordered bindings list. No
    // create/delete - trigger ids are fixed by Auth0, not creatable/deletable; reordering,
    // removing, or hand-adding a binding is all done by editing `bindings` and pushing.
    list: (api) => listTriggerRecords(api),
    get: (api, id) => getTriggerRecord(api, id),
    update: (api, id, body) => updateTriggerRecord(api, id, body),
    identifierField: "trigger_id",
    fileName: (record) => String(record.trigger_id),
  },
  {
    name: "prompts-text",
    displayName: "Prompts - Text",
    list: (api) => listPromptsTextRecords(api),
    get: (api, id) => getPromptsTextRecord(api, id),
    update: (api, id, body) => updatePromptsTextRecord(api, id, body),
    // Pull/push only for the first build - no deleteByBlanking yet (see "013 Add prompts custom
    // text.md").
    identifierField: "id",
    // Composite of (prompt, language) - there's no single id for this resource, just a prompt
    // name and a language in the path. See promptsTextEntity.ts's parsePromptsTextId for the
    // reverse.
    fileName: (record) => String(record.id),
  },
  {
    name: "prompts-settings",
    displayName: "Prompts - Settings",
    // GET/PATCH /prompts - the third, unrelated operation group under that path, alongside
    // "prompts-partials"/"prompts-text" just above (see management-api/prompts-settings/
    // get-settings.ts's own comment). A tenant-wide singleton, distinct from "settings" itself.
    isSingleton: true,
    get: (api) => api.promptsSettings.get(),
    update: (api, _id, body) =>
      api.promptsSettings.update(body as UpdatePromptsSettingsParams),
    fileName: () => "prompts-settings",
  },
  {
    name: "flow-vault-connections",
    displayName: "Vault Connections",
    // list() returns FlowsVaultConnectionSummary, missing `environment` - see
    // management-api/flow-vault-connections/README.md. Not worth a per-record get() just to close
    // that gap on a bulk pull.
    list: (api) =>
      api.flowVaultConnections.list() as unknown as Promise<Record<string, unknown>[]>,
    get: (api, id) =>
      api.flowVaultConnections.get(id) as unknown as Promise<Record<string, unknown>>,
    // `setup` is fully write-only - create()/update() never echo it back, so
    // flowVaultConnectionsEntity.ts restores the local value onto each response before it's
    // written to disk (see that file's own comment).
    create: (api, body) => createFlowVaultConnectionRecord(api, body),
    update: (api, id, body) => updateFlowVaultConnectionRecord(api, id, body),
    // No is_system-style guard here (vault connections have no built-in/undeletable records) -
    // the real constraint (can't delete a connection a flow still references) is enforced once
    // "flows" exists, not here. See management-api/flow-vault-connections/README.md.
    delete: (api, id) => api.flowVaultConnections.delete(id),
    identifierField: "id",
    referenceMatchField: "name",
    fileName: (record) => String(record.name),
  },
  {
    name: "flows",
    displayName: "Flows",
    // api.flows.list() already expands each record to its full shape (actions included) - see
    // management-api/flows/README.md.
    list: (api) => api.flows.list() as unknown as Promise<Record<string, unknown>[]>,
    get: (api, id) => api.flows.get(id) as unknown as Promise<Record<string, unknown>>,
    create: (api, body) =>
      api.flows.create(body as unknown as CreateFlowParams) as unknown as Promise<
        Record<string, unknown>
      >,
    update: (api, id, body) =>
      api.flows.update(id, body as unknown as UpdateFlowParams) as unknown as Promise<
        Record<string, unknown>
      >,
    // No is_system-style guard here (flows have no built-in/undeletable records) - the real
    // constraint (can't delete a flow a form still references) is enforced by deleteEntity.ts's
    // own assertNoFormReferencesFlow. See management-api/flows/README.md.
    delete: (api, id) => api.flows.delete(id),
    identifierField: "id",
    referenceMatchField: "name",
    fileName: (record) => String(record.name),
  },
  {
    name: "forms",
    displayName: "Forms",
    // api.forms.list() already expands each record to its full shape (nodes/start/ending/style
    // included) - see management-api/forms/README.md.
    list: (api) => api.forms.list() as unknown as Promise<Record<string, unknown>[]>,
    get: (api, id) => api.forms.get(id) as unknown as Promise<Record<string, unknown>>,
    create: (api, body) =>
      api.forms.create(body as unknown as CreateFormParams) as unknown as Promise<
        Record<string, unknown>
      >,
    update: (api, id, body) =>
      api.forms.update(id, body as unknown as UpdateFormParams) as unknown as Promise<
        Record<string, unknown>
      >,
    // No is_system-style guard here, and nothing references a form by a real id - forms sit at the
    // top of this project's three Flows-related entities' dependency order. An Action can still
    // reference one, but only ever by name via a "$$forms:..$$" cross-reference marker (an
    // Action's code calling api.prompt.render(formId) needs the Form's real id, confirmed with the
    // user 2026-12-18 - see crossReferenceMarkers.ts/resolveCrossReferences.ts and the "actions"
    // entry just below, moved here specifically for this), never a structured field on the form
    // itself. See management-api/forms/README.md.
    delete: (api, id) => api.forms.delete(id),
    identifierField: "id",
    referenceMatchField: "name",
    fileName: (record) => String(record.name),
  },
  {
    name: "actions",
    displayName: "Actions",
    list: (api) => api.actions.list(),
    get: (api, id) => api.actions.get(id),
    // Same cast-through-unknown reasoning as action-modules above.
    create: (api, body) => api.actions.create(body as unknown as CreateActionParams),
    update: (api, id, body) =>
      api.actions.update(id, body as unknown as UpdateActionParams),
    delete: (api, id) => api.actions.delete(id),
    resolveReferences: (api, record) => resolveActionModuleReferences(api, record),
    // Deploy is keyed purely off the local record's own `all_changes_deployed`, same as
    // action-modules' `all_changes_published` just above - no more import-only override.
    // Superseded 2026-12-2X: a brand-new Action used to always deploy on its first import
    // regardless of this field (confirmed with the user 2026-12-23 at the time), but that left no
    // way to import one as an undeployed draft - e.g. a migrated action with real external side
    // effects that shouldn't go live sight-unseen. push.ts's own confirmActionDeployment now asks,
    // per new action file, whether to deploy before import ever calls create(), and writes the
    // answer into this same field - so this check alone decides it, for push and import alike.
    publishAfterWrite: async (api, id, record) => {
      if (record.all_changes_deployed !== true) return undefined;
      return (await api.actions.deploy(id)) as unknown as Record<string, unknown>;
    },
    identifierField: "id",
    codeField: "code",
    hasSecrets: true,
    fileName: (record) => String(record.name),
  },
  // Moved here from right after "action-modules" (2026-12-18): orderEntitiesByDependency
  // (commands/push.ts) and localEntityNames (localEntityFiles.ts) both use this array's own
  // registration order as the one dependency order a multi-entity push/import/generate run follows
  // - "actions" needs to come after "flow-vault-connections"/"flows"/"forms" (an Action can
  // reference a Form by id, via api.prompt.render(), through a cross-reference marker only
  // resolvable once that Form has actually been imported - see the "forms" entry's own comment
  // above) and before "event-streams" (which needs a real action_id, already the case before this
  // move). Still after "action-modules" (resolveActionModuleReferences.ts's own requirement),
  // unaffected by this move since action-modules sits well before the Flows trio too. Confirmed
  // with the user this is a real, previously-unencoded ordering bug, not a style preference - see
  // plan 015's own "Scope broadened" section for the concrete example that depends on it.
  {
    name: "event-streams",
    displayName: "Event Streams",
    list: (api) =>
      api.eventStreams.list() as unknown as Promise<Record<string, unknown>[]>,
    get: (api, id) =>
      api.eventStreams.get(id) as unknown as Promise<Record<string, unknown>>,
    // Cast goes through `unknown` first - CreateEventStreamParams has a required `destination`
    // field and no catch-all index signature, same reasoning as custom-domains/resource-servers
    // above.
    create: (api, body) =>
      api.eventStreams.create(
        body as unknown as CreateEventStreamParams
      ) as unknown as Promise<Record<string, unknown>>,
    update: (api, id, body) =>
      api.eventStreams.update(
        id,
        body as unknown as UpdateEventStreamParams
      ) as unknown as Promise<Record<string, unknown>>,
    delete: (api, id) => api.eventStreams.delete(id),
    identifierField: "id",
    // An event stream's own `name` is optional and has no character restriction (confirmed
    // against the live OpenAPI reference) - used as-is anyway, same "no sanitization" precedent
    // clients' own fileName already set (see sanitizeForFileName's own doc comment above: only
    // "grants" needs it, every other entity's own name is filesystem-safe in practice).
    fileName: (record) => String(record.name),
  },
];

export function findEntityDefinition(name: string): EntityDefinition | undefined {
  return ENTITY_REGISTRY.find((entity) => entity.name === name);
}

// The one format every entity-selection prompt in this package shows an entity in -
// "<displayName> (<name>)", e.g. "Applications (clients)" - so the human-friendly name and the
// machine name (what --entity actually takes) are always shown together, never one without the
// other.
export function entityLabel(entity: EntityDefinition): string {
  return `${entity.displayName} (${entity.name})`;
}

// Alphabetical by displayName - the order every entity-selection prompt in this package lists
// entities in, regardless of which order they happen to be registered in above.
export function sortEntitiesByDisplayName<T extends { displayName: string }>(
  entities: readonly T[]
): T[] {
  return [...entities].sort((a, b) => a.displayName.localeCompare(b.displayName));
}
