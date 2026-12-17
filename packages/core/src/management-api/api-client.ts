// The shared, mechanical executor for every Management API call. It holds the domain/token so
// callers never pass them per call, and knows how to turn a request descriptor into an HTTP call
// (base URL, auth header, query serialization, response/error parsing). It knows nothing about
// what any particular endpoint means or any Auth0-specific rules - that's the entity modules'
// job (see clients/), which build descriptors for this client to execute.
//
// Every call is retried on a 429 (see retry.ts) before parseResponse ever sees it, so every entity
// namespace's get/list/create/update/delete gets rate-limit resilience for free - nothing above
// this layer needs to know it happens.

import chalk from "chalk";
import { DEFAULT_MAX_RETRIES, retryOn429 } from "./retry.js";

// PUT is only used by Guardian/MFA's full-replace write endpoints so far (see mfa-*/update-*.ts) -
// every other entity's write call is a PATCH.
export type HttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface RequestDescriptor {
  method: HttpMethod;
  path: string;
  // `object` rather than `Record<string, unknown>` - the SDK's per-endpoint params interfaces
  // (e.g. Management.GetClientRequestParameters) have no string index signature, so they aren't
  // structurally assignable to Record<string, unknown> even though every property is.
  query?: object;
  body?: unknown;
}

export interface ManagementApiClient {
  request<T>(descriptor: RequestDescriptor): Promise<T>;
}

export interface ManagementApiClientOptions {
  domain: string;
  token: string;
  // The calling token's own granted scopes, if known - unused by this bare client itself (it's
  // the composition root in index.ts that actually forwards this into each entity namespace as
  // their default `scopes`), but carried here since this is the one options object a caller
  // already builds to get a client at all.
  scopes?: string[];
  // How many times a 429 is retried before giving up - see retry.ts. Rarely worth overriding;
  // exposed mainly so a test (or a script issuing an unusually large burst of calls) can tune it.
  maxRetries?: number;
}

// Carries the HTTP status so a caller can react to a specific one (a 404 meaning "this local
// record no longer exists on the tenant," say) without parsing it back out of a message string.
// `data` is the full parsed error body (e.g. `errorCode`, validation `fields`) - kept alongside
// `message` rather than folded into it, so a CLI-level error printer can show the two separately.
export class ManagementApiError extends Error {
  constructor(
    public readonly status: number,
    path: string,
    apiMessage: string,
    public readonly data?: Record<string, unknown>
  ) {
    super(`Failed to ${path}: (${status}) ${apiMessage}`);
    this.name = "ManagementApiError";
  }
}

function buildUrl(domain: string, path: string, query?: object): string {
  const url = new URL(`https://${domain}/api/v2${path}`);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue;
    url.searchParams.set(key, String(value));
  }
  return url.toString();
}

async function parseResponse<T>(response: Response, path: string): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }

  const result = (await response.json()) as T & { message?: string };
  if (!response.ok) {
    throw new ManagementApiError(
      response.status,
      path,
      result.message ?? "",
      result as unknown as Record<string, unknown>
    );
  }
  return result;
}

export function createManagementApiClient(
  options: ManagementApiClientOptions
): ManagementApiClient {
  const { domain, token, maxRetries = DEFAULT_MAX_RETRIES } = options;

  return {
    request<T>({ method, path, query, body }: RequestDescriptor): Promise<T> {
      return retryOn429(
        async () => {
          const response = await fetch(buildUrl(domain, path, query), {
            method,
            headers: {
              Authorization: `Bearer ${token}`,
              ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
            },
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
          });

          return parseResponse<T>(response, path);
        },
        {
          maxRetries,
          onRetry: (attempt, delayMs) =>
            console.log(
              chalk.yellow(
                `Rate limited (429) on ${method} ${path} - retrying in ${delayMs}ms ` +
                  `(attempt ${attempt}/${maxRetries})`
              )
            ),
        }
      );
    },
  };
}
