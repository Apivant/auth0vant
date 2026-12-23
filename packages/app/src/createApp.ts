import crypto from "node:crypto";
import path from "node:path";
import { existsSync } from "node:fs";

import express from "express";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import session from "express-session";

import {
  createMemoryCache,
  loadTenantUserSchema,
  getUserSchemaFields,
  createAuthenticationApi,
  loadProjectConfig,
  loadTenantEnvFile,
  parseTenantFlag,
  type TokenCache,
  type SchemaField,
} from "auth0vant/packages/core/src/index.js";
import {
  missingAppUrls,
  resolveBaseUrl,
} from "auth0vant/packages/tenant/src/clientUrls.js";
import { createClientMiddleware } from "./clientMiddleware.js";
import { createM2mClientMiddleware } from "./m2mClientMiddleware.js";
import { readClients } from "./readClients.js";
import { validateClient } from "./validateClient.js";
import { Auth0Client } from "./types.js";
import { readTenantConfig } from "./readTenantConfig.js";
import { TENANTS_DIR, listTenantNames } from "./tenantRegistry.js";
import { renderClientListPage } from "./routes/client-list/handler.js";
import { handleErrorPage } from "./routes/error-page/handler.js";
import { handleAdminPage, handleAdminSwitch } from "./routes/admin/handler.js";
import { handleLogStreamWebhook } from "./routes/log-stream-webhook/handler.js";
import {
  handleAppPasswordPage,
  handleAppPasswordSubmit,
} from "./routes/app-password/handler.js";

declare module "express-serve-static-core" {
  interface Locals {
    auth0Domain: string;
    loginDomain: string;
    baseUrl: string;
    tenantDataDir: string;
    userSchemaFields: SchemaField[];
    client?: Auth0Client;
    authenticationApi?: ReturnType<typeof createAuthenticationApi>;
  }
}

declare module "express-session" {
  interface SessionData {
    pkceVerifier?: string;
    oauthState?: string;
    auth0UserId?: string;
    auth0UserEmail?: string;
    auth0ClientId?: string;
    auth0IdToken?: string;
    loginDomain?: string;
    appAuthenticated?: boolean;
  }
}

interface ActiveTenant {
  name: string;
  TENANT_DIR: string;
  tenantConfig: ReturnType<typeof readTenantConfig>;
}

export async function createApp() {
  const projectRoot = process.cwd();
  const {
    localAppPort,
    deployedAppBaseUrl: deployedUrl,
    appLinks,
  } = loadProjectConfig(projectRoot);
  const baseUrl = resolveBaseUrl(process.env, localAppPort);

  const tenantUserSchema = await loadTenantUserSchema(projectRoot);
  const tenantUserSchemaFields = tenantUserSchema
    ? getUserSchemaFields(tenantUserSchema)
    : [];

  const managementTokenCaches = new Map<string, TokenCache>();
  const getManagementTokenCache = (clientId: string): TokenCache => {
    if (!managementTokenCaches.has(clientId)) {
      managementTokenCaches.set(clientId, createMemoryCache());
    }
    return managementTokenCaches.get(clientId)!;
  };

  const sessionSecret =
    process.env.SESSION_SECRET ?? crypto.randomBytes(32).toString("hex");

  // The tenant currently selected for this running process - set once at startup if --tenant
  // was passed, and from then on only by a switch on /admin. Reset to undefined on every
  // restart; there is no persistence by design.
  let active: ActiveTenant | undefined;

  function requireActive(): ActiveTenant {
    if (!active) {
      throw new Error("No tenant is active - this route must run after the /admin gate.");
    }
    return active;
  }

  async function activateTenant(tenantName: string): Promise<void> {
    const TENANT_DIR = path.join(projectRoot, TENANTS_DIR, tenantName);

    // Merges this tenant's .env (client secrets, etc.) into process.env without touching
    // values already set there - so process-level settings (PORT, SESSION_SECRET, ...) loaded
    // for this running process are never disturbed by a later switch.
    loadTenantEnvFile(TENANT_DIR);

    const tenantConfig = readTenantConfig(TENANT_DIR);

    for (const client of readClients(TENANT_DIR)) {
      // Hidden from the demo entirely - validateClient already skips it internally, but
      // missingAppUrls doesn't know about hide_from_demo, so it's checked once here instead.
      if (client.client_metadata?.hide_from_demo === "true") {
        continue;
      }

      const errors = [
        ...validateClient(client, process.env),
        ...missingAppUrls(client, baseUrl).map((url) => `Missing ${url} for ${baseUrl}`),
        ...(deployedUrl
          ? missingAppUrls(client, deployedUrl).map(
              (url) => `Missing ${url} for ${deployedUrl}`
            )
          : []),
      ];
      if (errors.length > 0) {
        console.warn(`Warning: invalid client "${client.name}" (${client.client_id}):`);
        errors.forEach((e) => console.warn(`  - ${e}`));
      }
    }

    active = { name: tenantName, TENANT_DIR, tenantConfig };
  }

  const tenantNames = listTenantNames();
  const tenantFlag = parseTenantFlag();
  let defaultTenantName: string | undefined;

  if (tenantFlag) {
    if (!tenantNames.includes(tenantFlag)) {
      console.error(`No tenant directory found matching "--tenant ${tenantFlag}"`);
      process.exit(1);
    }
    defaultTenantName = tenantFlag;
  } else if (tenantNames.length === 1) {
    // Matches the CLI tooling's own selectTenant() convenience - skip selection entirely
    // when there's only one tenant directory to choose from.
    defaultTenantName = tenantNames[0];
  }

  if (defaultTenantName) {
    await activateTenant(defaultTenantName);
  }

  const app = express();

  // Shared across every tenant, not reloaded on an /admin switch - unlike TENANT_DIR, there's
  // only one of these per running process, regardless of how many tenants it can switch between.
  const staticDir = path.join(projectRoot, "app", "static");
  const staticDirExists = existsSync(staticDir);
  if (staticDirExists) {
    console.log(`Serving static files from ${staticDir}`);
  }

  // Files under app/static/protected/ are carved out of the public mount below and re-served
  // further down, once req.session exists and the app-password gate (if configured) has had a
  // chance to run - so they're served only to a session that's already passed it.
  const publicStaticMiddleware: RequestHandler = staticDirExists
    ? (req, res, next) => {
        if (req.path === "/protected" || req.path.startsWith("/protected/")) {
          next();
          return;
        }
        express.static(staticDir)(req, res, next);
      }
    : (_req, _res, next) => next();
  app.use("/static", publicStaticMiddleware);

  app.use(express.urlencoded({ extended: true }));
  app.use(express.json());

  const sessionOpts = {
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { secure: baseUrl.startsWith("https://") },
  };

  // Number of reverse proxy hops in front of this app (e.g. a CDN in front of
  // the host platform's own proxy counts as 2) - controls how Express's
  // req.ip (and anything derived from it, like X-Forwarded-For parsing)
  // walks back to the real client address. Defaults to 1 (a single hop,
  // the common case); override per deployment via TRUST_PROXY.
  app.set("trust proxy", Number(process.env.TRUST_PROXY ?? 1));
  app.use(session(sessionOpts));

  // Not linked from anywhere, and unprotected unless APP_PASSWORD is set below - this is a demo
  // convenience, not a secured admin surface. Registered before the gates below so these two
  // routes are reachable whether or not a tenant is currently active.
  app.get("/admin", (_request, response) => {
    return handleAdminPage({
      response,
      tenantNames: listTenantNames(),
      currentTenantName: active?.name,
    });
  });

  app.post("/admin", (request, response) => {
    return handleAdminSwitch({
      request,
      response,
      tenantNames: listTenantNames(),
      currentTenantName: active?.name,
      activateTenant,
    });
  });

  // Fires async from Auth0 (https://auth0.com/docs/customize/log-streams/custom-log-streams),
  // with no session and no relationship to whichever tenant is currently active - so this is
  // registered here, alongside /admin, rather than behind the active-tenant gate below.
  // :tenantName is optional ({/...} - Express 5/path-to-regexp@8 syntax, not the old "?" suffix)
  // so a log stream generated before this existed still reaches the handler, which falls back to
  // matching the event's hostname when the segment isn't present.
  app.post("/webhooks/auth0-log-stream{/:tenantName}", (request, response) => {
    return handleLogStreamWebhook({ request, response, projectRoot });
  });

  // Optional gate in front of every other route (including /admin) - set APP_PASSWORD to require
  // it once per session. Registered after /admin and the webhook above so both stay reachable:
  // a request either one has already handled never reaches the app.use() below.
  const appPassword = process.env.APP_PASSWORD;

  if (appPassword) {
    app.get("/app-password", (request, response) => {
      return handleAppPasswordPage({ request, response });
    });

    app.post("/app-password", (request, response) => {
      return handleAppPasswordSubmit({ request, response, appPassword });
    });

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.session.appAuthenticated) {
        next();
        return;
      }
      res.redirect(`/app-password?return_to=${encodeURIComponent(req.originalUrl)}`);
    });
  }

  // Files under app/static/protected/ - carved out of the public /static mount above and
  // registered here instead, after the APP_PASSWORD gate above, so an unauthenticated request
  // never reaches them (the gate's own app.use() already redirects it away first). With no
  // APP_PASSWORD configured, that gate doesn't exist and these are served like any other static
  // file.
  const protectedStaticDir = path.join(staticDir, "protected");
  if (staticDirExists && existsSync(protectedStaticDir)) {
    app.use("/static/protected", express.static(protectedStaticDir));
  }

  // Every other route needs an active tenant to do anything meaningful - redirect to /admin
  // until one is selected (e.g. right after a restart with no --tenant flag).
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!active) {
      res.redirect("/admin");
      return;
    }
    res.locals.auth0Domain = active.tenantConfig.tenantDomain;
    res.locals.loginDomain = active.tenantConfig.loginDomain;
    res.locals.baseUrl = baseUrl;
    res.locals.tenantDataDir = active.TENANT_DIR;
    res.locals.userSchemaFields = tenantUserSchemaFields;
    next();
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).send(err.message);
  });

  const anyClientMiddleware = createClientMiddleware(() =>
    readClients(requireActive().TENANT_DIR)
  );

  const loginableClientMiddleware = createClientMiddleware(
    () => readClients(requireActive().TENANT_DIR),
    {
      loginableOnly: true,
    }
  );

  const createUsersClientMiddleware = createM2mClientMiddleware(
    () => requireActive().TENANT_DIR,
    tenantUserSchema,
    getManagementTokenCache,
    "create:users"
  );

  const readUsersClientMiddleware = createM2mClientMiddleware(
    () => requireActive().TENANT_DIR,
    null,
    getManagementTokenCache,
    "read:users"
  );

  // Generic across every demo - no reason for a project's own serve.ts to need to customize
  // these, unlike the rest of the routes it registers itself.
  app.get("/", (_request, response) => {
    return renderClientListPage({ response, env: process.env, appLinks });
  });

  app.get("/error-page", (request, response) => {
    return handleErrorPage({ request, response });
  });

  return {
    app,
    anyClientMiddleware,
    loginableClientMiddleware,
    createUsersClientMiddleware,
    readUsersClientMiddleware,
    localAppPort,
  };
}
