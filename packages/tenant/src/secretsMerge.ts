// An action/action-module's secrets[].value is write-only - the Management API never echoes it
// back on create/update, only { name, updated_at }. Writing an API response straight to disk (the
// normal push/import flow) would silently drop whatever value (or ##NAME## placeholder - see
// keywordPlaceholders.ts) the local file had, even though the push that just ran means it's
// genuinely still set on the tenant. So the value locally resolved and just sent is restored into
// the API's response, matched by name, before that response gets written back - everything else
// the API returned (including a fresh updated_at) is left as-is.
export function restoreSecretsValues(
  resolvedLocal: Record<string, unknown>,
  apiResponse: Record<string, unknown>
): Record<string, unknown> {
  if (!Array.isArray(resolvedLocal.secrets) || !Array.isArray(apiResponse.secrets)) {
    return apiResponse;
  }

  const localByName = new Map(
    (resolvedLocal.secrets as Record<string, unknown>[])
      .filter((secret) => typeof secret?.name === "string")
      .map((secret) => [secret.name as string, secret])
  );

  return {
    ...apiResponse,
    secrets: (apiResponse.secrets as Record<string, unknown>[]).map((secret) => {
      const local = localByName.get(secret.name as string);
      return local && "value" in local ? { ...secret, value: local.value } : secret;
    }),
  };
}
