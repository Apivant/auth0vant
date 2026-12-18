# Add a GUI

I'd like to explore the idea of adding a GUI on top of this tool. The CLI command documentation here outlines everything that the app should offer:

docs/commands

This will always be CLI-first so features will be built, tested, and documented there first but the tenant configuration portion would be great as an app. 

I want this to be as easy to use out of the box as possible. Two ideas that come to mind:

- A multi-platform electron app. I'm not sure how updates would work or if this would require technical knowledge to compile locally.
- A web app, running on the same testing app that exists already. I'm not sure how it would connect to local files or if we'd need to open up port or security holes to do this.

---

## Agent notes

Discussion only so far, nothing built. Captured 2026-12-18.

### On Electron vs. web app

Neither of the two options as framed is quite right - lean toward a third: a **local web app
launched from the CLI**, the pattern tools like Prisma Studio or Drizzle Studio use. A new command
(e.g. `demo gui`) starts a server bound to `127.0.0.1` only and opens the browser automatically;
it talks directly to the local tenant-config files and `packages/tenant-config` read/write modules
in-process, since it's running from inside the project directory with the same filesystem access
the CLI already has.

This answers both open questions in the two bullets above directly: no Electron build/sign/
auto-update pipeline to maintain, and no port/security exposure since it never binds beyond
localhost - same trust boundary the CLI already operates in. The tradeoff against Electron is that
it's less "app-like" (no dock icon, no persistent background process, needs a terminal open), but
that fits this project's CLI-first philosophy (see `AGENTS.md`) better than a packaged desktop app
would, and it can reuse `serve.ts`/`createApp` plumbing instead of inventing an IPC bridge for
file access.

Whether this reuses the existing demo app's process (`serve.ts`, new routes) or is a separate
`demo gui` entry point/port is still open - keeping tenant-config management and the login-testing
demo decoupled is probably cleaner, but worth deciding once there's a clearer picture of what the
GUI actually renders.

### Open question: what does a GUI add for someone already in the CLI?

Raised by the user, unresolved. Before scoping screens or commands, worth being honest about what
the CLI can't already do well, since every `tenant-config` command already has flags, prompts, and
JSON output. Candidate answers to test against, not yet decided:

- **Comparison/diff views** - seeing a `pull` vs. local-file diff, or a cross-entity reference
  graph (see plan 015), as a rendered table/tree instead of terminal text.
- **Exploration without memorizing flags** - browsing entities/relationships when you don't yet
  know what you're looking for, vs. a CLI which assumes you know the command and entity type.
- **Handing it to someone non-technical** - a teammate who needs to check or tweak tenant config
  but won't run `tsx` commands. This is the strongest case for a GUI existing at all; if the
  answer is "no, it's always the same person who's already comfortable with the CLI," the value
  of a GUI drops a lot and this plan may not be worth the build cost right now.

Figuring out which of these (if any) is the real motivation should come before picking a v1 scope
(read-only inspection vs. read-write with `push`/`generate`/`clone` triggered from the GUI).

