import { ManagementApiError } from "auth0vant/packages/core/src/index.js";
import type {
  CreateEmailProviderParams,
  UpdateEmailProviderParams,
} from "auth0vant/packages/core/src/management-api/email-provider/index.js";
import type { Auth0ManagementApiClient } from "./entityRegistry.js";

// Drops any sub-field whose value is blank/missing, then drops "credentials" itself entirely if
// nothing real is left - a field present but empty (`{ api_key: "" }`, left over from a generate
// run where that field was declined, or a hand-edit) is treated the same as the field never having
// been there to begin with. Returns undefined for "nothing to send," never `{}` - see
// updateEmailProviderRecord's own reasoning on why that distinction matters.
function cleanCredentials(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const nonEmpty = Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      ([, fieldValue]) =>
        fieldValue !== "" && fieldValue !== undefined && fieldValue !== null
    )
  );
  return Object.keys(nonEmpty).length > 0 ? nonEmpty : undefined;
}

// A singleton with separate create/update endpoints but no id at all in either path - unlike
// branding-themes (its own get-or-create needs a live GET first, to learn the existing record's
// themeId before it can call update() with it), email provider's update() needs nothing from a
// prior GET, so this tries update() first and only falls back to create() on a 404 (the provider
// has never been configured) - the same inverse "try update, create on 404" shape
// emailTemplatesEntity.ts's own updateEmailTemplateRecord already uses, for the same reason: a
// local file's record here never carries an id to check for existence by any other means.
export async function updateEmailProviderRecord(
  api: Auth0ManagementApiClient,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const rawCredentials = body.credentials;
  const credentialsToSend = cleanCredentials(rawCredentials);
  const { credentials: _ignored, ...rest } = body;
  // Omitting "credentials" from the request entirely (not even `{}`) when there's nothing real
  // to send is deliberate, not just tidy - PATCH /emails/provider only preserves the tenant's
  // existing credentials when the field is left out of the request altogether; sending it at all
  // (even blank/placeholder-less) resets them, a real, previously-reported Auth0 API behavior
  // (see auth0/terraform-provider-auth0#1377, fixed by #1411 by making the Terraform provider do
  // exactly this). So a push that's only changing e.g. default_from_address/enabled must never
  // include "credentials" unless there's actually something new in it worth sending.
  const toSend = credentialsToSend ? { ...rest, credentials: credentialsToSend } : rest;

  let response: Record<string, unknown>;
  try {
    // `toSend` is whatever the local file's own fields are (minus a blank/missing credentials) -
    // trusted to match the API's own shape, same reasoning as every other entity's
    // update()/create() cast in entityRegistry.ts.
    response = await api.emailProvider.update(toSend as UpdateEmailProviderParams);
  } catch (err) {
    if (!(err instanceof ManagementApiError) || err.status !== 404) throw err;
    // Cast goes through `unknown` first - CreateEmailProviderParams requires name/credentials,
    // which TS can't confirm a bare Record<string, unknown> satisfies; trusted the same way as
    // the update() cast above. A brand-new provider genuinely needs real credentials (except
    // "custom") - if toSend has none, Auth0's own validation error here is the right outcome,
    // nothing to special-case.
    response = await api.emailProvider.create(
      toSend as unknown as CreateEmailProviderParams
    );
  }

  // Nothing was sent for credentials, so there's nothing to merge back from either - the
  // response's own view of it (write-only-stripped either way, see below) isn't a safe
  // replacement for whatever the local file already had, so that's kept exactly as it was
  // instead of being touched at all. (`credentials: undefined` here, when rawCredentials never
  // existed on body in the first place, simply never serializes - see writeEntityRecord's own
  // plain JSON.stringify.)
  if (!credentialsToSend) {
    return { ...response, credentials: rawCredentials };
  }

  // `credentials` is write-only - confirmed via the SDK's own types (see
  // management-api/email-provider/README.md's "credentials is write-only" section): a create/
  // update response never echoes back the actual secret (api_key/accessKeyId/secretAccessKey/
  // smtp_pass/clientSecret/connectionString, depending on provider), only the handful of non-
  // secret identifying fields (api_user/region/smtp_host/smtp_port/smtp_user). Writing that
  // response straight to disk would silently drop whatever secret (or ##NAME## placeholder - see
  // keywordPlaceholders.ts) was just sent, even though it's genuinely still set on the tenant - so
  // what was just sent is merged back over the response's own credentials before this returns,
  // the same reasoning as actions' own secrets[].value handling (secretsMerge.ts's
  // restoreSecretsValues), just for a flat object instead of an array. remaskPlaceholders (called
  // on whatever this returns, same as every other entity) then turns any resolved placeholder back
  // into its ##NAME## form before it's written locally.
  return {
    ...response,
    credentials: {
      ...(response.credentials as Record<string, unknown> | undefined),
      ...credentialsToSend,
    },
  };
}
