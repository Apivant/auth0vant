# auth0-demo-app

The Express demo app's supporting code: `createApp()`, every route handler, and every page
renderer. A project wires these into its own `serve.ts` and runs it directly (`tsx serve.ts` /
`npm start`).

## `createApp()`

Builds the Express app - session, static files, locals, and tenant-aware client middleware - and
registers three routes that never vary across demos: `/` (the client list), `/error-page`, and
`/admin`. `/static` serves the project's own root `_static/` directory (no-op if it doesn't exist),
shared across every tenant and never reloaded on an `/admin` switch. Returns:

| Key                           | What it is                                                       |
| ----------------------------- | ---------------------------------------------------------------- |
| `app`                         | The Express app                                                  |
| `anyClientMiddleware`         | Looks up `:clientId` into `res.locals.client`, 404s if not found |
| `loginableClientMiddleware`   | Same, restricted to clients configured for login                 |
| `createUsersClientMiddleware` | M2M-authenticates for the `create:users` grant                   |
| `readUsersClientMiddleware`   | M2M-authenticates for the `read:users` grant                     |

### App password

Set `APP_PASSWORD` to require a password before any route (including `/admin`) is reachable.
`GET`/`POST /app-password` show and check the form; a correct submission is remembered for the
rest of the session, so it isn't asked again until the process restarts. With `APP_PASSWORD`
unset, the app behaves exactly as before - no prompt, no gate.

### Tenant selection

`createApp()` manages the active tenant itself, in memory, for the life of the process:

- At startup, `--tenant <name>` (parsed the same way the CLI tooling does) sets the initial active
  tenant, matched against a directory under `./tenants`. With no flag, the process starts with no
  tenant active.
- `GET /admin` and `POST /admin` - unprotected, and not linked from anywhere else - list every
  tenant directory and let you switch the active one at any time, including after startup.
- Until a tenant is active, every route other than `/admin` redirects there. This is the state
  right after a restart with no `--tenant` flag.
- Switching tenants re-reads that tenant's config from disk (clients, grants, `.auth0vant.json`'s
  `domain`, etc.) and merges its `.env` into `process.env` without overwriting values
  already set there - so process-level settings (`SESSION_SECRET`, `TRUST_PROXY`) loaded at
  startup are never disturbed by a later switch, while per-tenant secrets (`CLIENT_ID_<id>_SECRET`,
  ...) for the newly active tenant become available. The local port and deployed URL aren't part
  of this at all - they come once, at startup, from the project's own root `.auth0vant.json` (see
  the root README's "Project config"), independent of whichever tenant is active.
- There is no persistence: a restart always comes back up with no tenant active (or whatever
  `--tenant` specifies), never whatever was last selected via `/admin`.

## Route handlers and page renderers

Each of these takes `{ request, response, env }` (some take `{ response, env }` only) and handles
one route: `handleChangePasswordEmail`, `handleChangePasswordLink`, `handleVerifyEmail`,
`handleLoginRedirect`, `handleLogout`, `handleCreateUser`, `handleSearchUsers`,
`handleStoreIdToken`, `handleSessionTransfer`, `renderClientPage`, `renderCallbackPage`. Also
exported: `detectLoginMethod` (backend vs. frontend/SPA, per client) and `resolveBaseUrl`.

## Wiring a project's `serve.ts`

```ts
import {
  createApp,
  handleLoginRedirect,
  renderCallbackPage,
  resolveBaseUrl,
  // ...
} from "auth0vant/packages/app/src/index.js";

const { app, loginableClientMiddleware /* ... */ } = await createApp();

app.get("/login/:clientId", loginableClientMiddleware, (request, response) => {
  return handleLoginRedirect({ request, response, env: process.env });
});
// ...
app.listen(port, () => {
  console.log(`Server running at ${resolveBaseUrl(process.env)} on port ${port}`);
});
```

Each project declares its own route list this way - which paths exist, in what order, with what
middleware - so it can add custom behavior or comments around any of them, skip ones it doesn't
need, or mount its own extra routes alongside. `aid-demo-trading-tech`'s `serve.ts` is an example:
a reduced route list, plus its own mock backend API routes mounted alongside.

## Session delegation

`renderCallbackPage` takes an optional `sessionDelegationIdTokenClaim` option: the name of an ID
token claim carrying a session-delegation subject token (one user acting as another - e.g.
`aid-demo-trading-tech`'s `impersonation_subject_jwt`). When that claim is present on login, this
module renders the "Continue session delegation" callout and its link to `/session-transfer`
itself - a project just names the claim.

This only applies to backend login flows, since the exchange happens server-side via
`/session-transfer`; passing it for a frontend (SPA) client throws. A project whose callback route
serves multiple client types should check `detectLoginMethod(...) === "backend"` itself before
passing the option, the way `aid-demo-trading-tech`'s `serve.ts` does.

## Dependencies

Depends on `auth0-demo-core` and `express`/`express-session` only - running or deploying this app
never needs `auth0-checkmate` installed (used only by `validate`'s `event-streams` checks). Neither
this app nor anything else in the project depends on `auth0-deploy-cli` anymore - removed entirely,
along with the legacy export/import/deploy pipeline it backed.
