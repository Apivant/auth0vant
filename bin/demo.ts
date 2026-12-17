#!/usr/bin/env -S npx tsx
// The single CLI entry point - see projects/003 Restructure.md for why this exists and what it
// replaces.
//
// Imports below use the "auth0vant/packages/<pkg>/src/..." subpath form, not each
// package's own short workspace name (e.g. "auth0-demo-app") - the short names only resolve via
// npm workspace symlinks, which exist in this repo's own (gitignored) node_modules but never ship
// with an installed copy of this package, so code meant to run from an installed module (this CLI
// included) has to reach every other internal package this same way.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { printCliError } from "auth0vant/packages/core/src/index.js";
import { registerBulkImportCommand } from "auth0vant/packages/bulk-import/src/index.js";
import {
  registerCloneCommand,
  registerDeleteCommand,
  registerFixCommand,
  registerGenerateCommand,
  registerInitCommand,
  registerPullCommand,
  registerPushCommand,
  registerReportCommand,
  registerTokenCommand,
  registerValidateCommand,
  registerValidateListCommand,
  registerWatchCommand,
} from "auth0vant/packages/tenant-config/src/index.js";
import { Command } from "commander";

// Read rather than hardcoded so `demo --version` always matches the installed package, not
// whatever was typed into this file when the CLI was last touched.
const here = dirname(fileURLToPath(import.meta.url));
const { version } = JSON.parse(
  readFileSync(join(here, "..", "package.json"), "utf-8")
) as {
  version: string;
};

const program = new Command();

program
  .name("demo")
  .description(
    "Build, configure, and run an Auth0 demo app without publishing anything to npm."
  )
  .version(version);

registerInitCommand(program);
registerCloneCommand(program);
registerValidateCommand(program);
registerValidateListCommand(program);
registerPullCommand(program);
registerGenerateCommand(program);
registerPushCommand(program);
registerReportCommand(program);
registerWatchCommand(program);
registerFixCommand(program);
registerDeleteCommand(program);
registerTokenCommand(program);
registerBulkImportCommand(program);

// parseAsync (not parse) so an async command's own rejection is actually awaited here, rather
// than escaping as an unhandled rejection Node prints as a raw stack trace - this is the one
// place that printCliError ever needs to be called from.
try {
  await program.parseAsync();
} catch (err) {
  printCliError(err);
  process.exitCode = 1;
}
