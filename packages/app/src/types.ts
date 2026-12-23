import type { Client } from "auth0vant/packages/core/src/management-api/clients/index.js";
import type { Connection as ManagementConnection } from "auth0vant/packages/core/src/management-api/connections/index.js";

export type Auth0ClientType = "regular_web" | "spa" | "native" | "non_interactive";

// Required fields from the Management API's own Client type (auth0vant's own canonical type,
// `Management.Client` under the hood - the exact shape `pull`/`push` already read/write these
// tenant JSON files as, replacing an equivalent type this project previously borrowed from
// auth0-deploy-cli, before that dependency was removed).
// app_type and token_endpoint_auth_method are widened to string because values
// are read from JSON files, not from a typed API response.
export type Auth0Client = Omit<
  Required<
    Pick<
      Client,
      | "client_id"
      | "name"
      | "app_type"
      | "grant_types"
      | "token_endpoint_auth_method"
      | "callbacks"
      | "allowed_logout_urls"
      | "web_origins"
    >
  >,
  "app_type" | "token_endpoint_auth_method"
> &
  Pick<Client, "logo_uri" | "client_metadata" | "description" | "is_first_party"> & {
    app_type: Auth0ClientType;
    token_endpoint_auth_method: string;
  };

export type Connection = ManagementConnection;

export interface TenantConfig {
  tenantDomain: string;
  loginDomain: string;
  customDomains: string[];
  defaultCustomDomain: string | null;
  friendlyName: string;
}

export type LoginMethod = "backend" | "frontend";

export type { CreateUserBody as TenantUserBody } from "auth0vant/packages/core/src/index.js";
