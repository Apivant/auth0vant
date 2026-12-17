# Demo application for tenant configuration

The application being built here is used to deploy, test, and demo proof-of-concept development for CIAM systems built on Auth0. We want to be able to work in Auth0 config in this directory, deploy that config to a demo tenant in a safe, non-destructive way, and have an application use that config at runtime to build out application functionality.

There is a thin `serve.ts` in every client project that pulls in functionality from the modules here to read a specific tenant configuration and provide functionality based on that configuration. Apps that allow login will provide that functionality using the grants they are configured for. The idea is that most/all of the functional code is in a module that can be re-used across demos.

## Architecture Notes

- `serve.ts` should be very thin but allow customization to be passed to the different routes. This file is expected to be different across client projects.
-
- `createApp.ts` sets up the Express app, session, and shared middleware. All startup validation logs warnings but does not exit.
- `clientMiddleware` sets `res.locals.client` and `res.locals.authenticationApi`. Only the client lookup is in a try/catch (404); downstream errors propagate to the Express error handler.
- `createAuthenticationApi` asserts `domain` and `clientId` at construction time - tests that exercise `clientMiddleware` must set `res.locals.auth0Domain`.
- The error handler in `createApp.ts` is currently registered before routes, which means it won't catch async route errors in Express 5. It should be moved after routes are registered.

## Development Workflow

Please defer to the AGENTS.md file in the root of this project.
