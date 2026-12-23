import { strict as assert } from "node:assert";
import { printStepDone, type PromptSession } from "auth0vant/packages/core/src/index.js";
import { findEntityDefinition, type EntityDefinition } from "../../entityRegistry.js";
import { readEntityRecord, writeEntityRecord } from "../../localEntityFiles.js";
import type { CreatedRecord } from "../offerToImportCreated.js";

// Only the "auth0_managed_certs" provisioning type is offered here - the one that just needs a
// CNAME pointed at the value Auth0 returns after create. A self-managed cert needs its own
// uploaded certificate/key out of band, which doesn't fit this generate flow's "basic structure"
// scope.
const CUSTOM_DOMAIN_TYPE = "auth0_managed_certs";

async function localFileExists(
  tenantDir: string,
  entity: EntityDefinition,
  domain: string
): Promise<boolean> {
  try {
    await readEntityRecord(tenantDir, entity, domain);
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw err;
  }
}

export async function handleCustomDomain(
  tenantDir: string,
  prompts: PromptSession
): Promise<CreatedRecord[]> {
  const entity = findEntityDefinition("custom-domains");
  if (!entity) throw new Error('"custom-domains" isn\'t registered in entityRegistry.ts');

  const domain = await prompts.text("Custom domain (e.g. login.example.com)");
  assert(domain, "A domain name is required.");

  if (await localFileExists(tenantDir, entity, domain)) {
    const overwrite = await prompts.confirm(
      `"${entity.name}/${domain}.json" already exists - overwrite?`
    );
    if (!overwrite) {
      console.log("Cancelled.");
      return [];
    }
  }

  // domain/type are the only two fields POST /custom-domains requires
  // (https://auth0.com/docs/api/management/v2/custom-domains/post-custom-domains) - everything
  // else (tls_policy, custom_client_ip_header, domain_metadata, relying_party_identifier) is
  // optional and left for a hand-edit if needed, same "basic structure" scope as other built-in
  // generate types.
  const filePath = await writeEntityRecord(tenantDir, entity, {
    domain,
    type: CUSTOM_DOMAIN_TYPE,
  });
  printStepDone(`Created ${filePath}`);
  console.log(
    "Run `push --import` to create this on the tenant - it will show you the DNS CNAME record to add before the domain can verify."
  );
  return [{ entity, baseFileName: domain }];
}
