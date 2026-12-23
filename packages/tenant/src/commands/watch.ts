import { strict as assert } from "node:assert";
import { watch, type FSWatcher } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import chalk from "chalk";
import type { Command } from "commander";
import {
  formatStepDone,
  loadTenantUserSchema,
  ManagementApiError,
  PromptSession,
  type SelectOption,
} from "auth0vant/packages/core/src/index.js";
import { bootstrapTenant } from "../bootstrapTenant.js";
import { runGenerate } from "./generate.js";
import type { Auth0ManagementApiClient, EntityDefinition } from "../entityRegistry.js";
import {
  confirmAndRemoveMissingRecord,
  hasCodeSidecars,
  localFileNames,
  readEntityRecord,
} from "../localEntityFiles.js";
import { pullSingleFile } from "../pullEntity.js";
import { importSingleFile, isExistingRecord, pushSingleFile } from "../pushEntity.js";
import { reconcileAfterModulePublish } from "../reconcileModuleVersion.js";
import { reconcileActionTriggerBindings } from "../reconcileTriggerBindings.js";
import { LEVEL_COLOR } from "../validate/utils/levels.js";
import {
  filterWarningFindings,
  validateChangedRecord,
} from "../validateChangedRecord.js";
import { validateWatchedFiles } from "../validateWatchedFiles.js";
import { baseFileNameFromWatchEvent } from "../watchEventFileName.js";
import { resolveWatchTargets, type WatchTarget } from "../watchTargets.js";

// OFF: don't validate at all before deploying.
// ON: before every deploy, validate the full set of currently-watched files (not just the one
// that changed) and print any findings - informational only, never blocks the deploy.
// BLOCK: before deploying, validate just the changed file - a warning-level finding (critical/
// important) blocks that deploy outright, with no override. Fix the file and save again to retry.
const VALIDATE_MODES = ["off", "on", "block"] as const;
type ValidateMode = (typeof VALIDATE_MODES)[number];

function nextValidateMode(mode: ValidateMode): ValidateMode {
  return VALIDATE_MODES[(VALIDATE_MODES.indexOf(mode) + 1) % VALIDATE_MODES.length]!;
}

interface WatchOptions {
  tenant?: string;
  file?: string[];
  entity?: string[];
  all: boolean;
  skipPullPrompt: boolean;
  validateMode: ValidateMode;
  autoDeploy: boolean;
}

const DEBOUNCE_MS = 500;
// How long a "this write is ours, ignore the next fs event for it" suppression lasts before
// expiring on its own - a safety net so a stuck suppression (the expected event never arrives)
// can't silently eat a later, real change to the same file forever.
const SELF_WRITE_SUPPRESS_MS = DEBOUNCE_MS * 4;

interface PendingChange {
  entity: EntityDefinition;
  baseFileName: string;
}

function pendingKey(entity: EntityDefinition, baseFileName: string): string {
  return `${entity.name}/${baseFileName}`;
}

// Matches the actual on-disk path for a flat entity (clients/My App.json) and the record's own
// directory for a codeField/nestedCodeFields entity (actions/my-action), whose single record is
// really metadata.json plus one or more sidecar files - see baseFileNameFromWatchEvent below. A
// singleton codeField entity (branding-ulp) has no baseFileName-named subdirectory at all (see
// localEntityFiles.ts's recordDirectory) - its own top-level directory already is the one record.
function recordLabel(entity: EntityDefinition, baseFileName: string): string {
  if (!hasCodeSidecars(entity)) return `${entity.name}/${baseFileName}.json`;
  return entity.isSingleton ? `${entity.name}` : `${entity.name}/${baseFileName}`;
}

// Refreshes exactly what's already local for whatever's about to be watched - the files a --file
// target named, or (for an entity/all target) every file already in that entity's local directory,
// never a full bulk pull of the entity's complete, live remote set. Watch is for keeping files
// already being tracked in sync while editing/pushing, not for discovering new records from the
// tenant - and refreshing only what's already here keeps this fast and avoids the kind of large,
// simultaneous API burst a true "pull everything" would mean for a big entity (see
// concurrency.ts's own comment on why that's worse than it sounds). Confirmed with the user
// 2026-12-17: this is the default now, not just an option - run a real `pull` first if a local
// directory needs new records seeded in before watching it.
//
// Called before any fs.watch is set up - but that alone isn't enough to keep these writes from
// ever reaching the watchers created right after: on macOS, Node's recursive fs.watch is backed by
// FSEvents, which can still deliver an event for a write that happened just before the watcher was
// registered. Every file this touches (written or removed) is returned so the caller can mark it
// as an expected self-write (see markSelfWrite) before creating those watchers, the same
// suppression a deploy's own writes already rely on.
async function pullWatchedTargets(
  api: Auth0ManagementApiClient,
  tenantDir: string,
  prompts: PromptSession,
  targets: WatchTarget[]
): Promise<PendingChange[]> {
  const touched: PendingChange[] = [];

  for (const target of targets) {
    const baseFileNames =
      target.fileNames ?? new Set(await localFileNames(tenantDir, target.entity));

    for (const baseFileName of baseFileNames) {
      try {
        const filePath = await pullSingleFile(
          api,
          tenantDir,
          target.entity,
          baseFileName
        );
        printDone(prompts, `Pulled ${filePath}`);
        touched.push({ entity: target.entity, baseFileName });
      } catch (err) {
        if (err instanceof ManagementApiError && err.status === 404) {
          await confirmAndRemoveMissingRecord(
            prompts,
            tenantDir,
            target.entity,
            baseFileName
          );
          touched.push({ entity: target.entity, baseFileName });
          continue;
        }
        throw err;
      }
    }
  }

  return touched;
}

// Matches core's printStepDone/printStepInfo/printWarning styling, but routed through
// prompts.print() so none of it ever gets interleaved with the pinned menu line below.
function printDone(prompts: PromptSession, message: string): void {
  prompts.print(formatStepDone(message));
}
function printInfo(prompts: PromptSession, message: string): void {
  prompts.print(chalk.dim(message));
}
function printIssue(prompts: PromptSession, message: string): void {
  prompts.print(chalk.yellow(message));
}

async function runWatch(options: WatchOptions, prompts: PromptSession): Promise<void> {
  assert(
    (VALIDATE_MODES as readonly string[]).includes(options.validateMode),
    `Invalid --validate-mode "${options.validateMode}". Valid options: ${VALIDATE_MODES.join(", ")}`
  );

  const tenantsRoot = join(process.cwd(), "tenants");
  const { tenantName, tenantDir, api } = await bootstrapTenant(
    tenantsRoot,
    prompts,
    options.tenant,
    { requireWriteAccess: true }
  );

  const targets = await resolveWatchTargets(tenantsRoot, tenantDir, options, prompts);
  const watchedEntityNames = [...new Set(targets.map((target) => target.entity.name))];

  // Optional - a project without a user-schema.ts just skips the checks that depend on it (same
  // as runValidate.ts's own use of this).
  const userSchema = await loadTenantUserSchema(process.cwd());

  // Keys currently expecting exactly one more fs event that's actually our own write, not a
  // user edit - see markSelfWrite. Declared ahead of the pre-watch pull below (not just the
  // per-deploy writes further down) so a pulled file's own write can be marked too, before any
  // fs.watch is listening for it.
  const selfWrites = new Set<string>();
  const selfWriteTimers = new Map<string, ReturnType<typeof setTimeout>>();

  // Call right before writing a file outside of a direct user edit - either as part of a deploy,
  // or for a file the pre-watch pull below just wrote/removed - so the fs event that write
  // produces doesn't get mistaken for a new, independent change and queued right back up.
  function markSelfWrite(key: string): void {
    selfWrites.add(key);
    const existing = selfWriteTimers.get(key);
    if (existing) clearTimeout(existing);
    selfWriteTimers.set(
      key,
      setTimeout(() => {
        selfWrites.delete(key);
        selfWriteTimers.delete(key);
      }, SELF_WRITE_SUPPRESS_MS)
    );
  }

  function consumeSelfWrite(key: string): boolean {
    if (!selfWrites.delete(key)) return false;
    const timer = selfWriteTimers.get(key);
    if (timer) clearTimeout(timer);
    selfWriteTimers.delete(key);
    return true;
  }

  if (!options.skipPullPrompt) {
    const shouldPull = await prompts.confirm(
      "Pull the latest from the tenant before watching?"
    );
    if (shouldPull) {
      const touched = await pullWatchedTargets(api, tenantDir, prompts, targets);
      // The watchers created below start listening immediately after this - mark every file the
      // pull just touched as an expected self-write first, so a trailing fs event for one of
      // these writes (see pullWatchedTargets' own comment on why that can still happen) is
      // silently swallowed instead of being queued up as a change to deploy right back.
      for (const { entity, baseFileName } of touched) {
        markSelfWrite(pendingKey(entity, baseFileName));
      }
    }
  }

  // Mutable, not read straight off `options` - the idle menu's toggle lets this flip mid-session,
  // which a `const` read from `options.autoDeploy` couldn't reflect.
  let autoDeploy = options.autoDeploy;
  let validateMode = options.validateMode;

  const pending = new Map<string, PendingChange>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  // True for the whole duration of a menu-triggered `generate` run (see runGenerateMenu below) -
  // checked by scheduleChange's own debounced callback so a file generate just wrote (which isn't
  // marked as a self-write the way deployOne's own writes are, since generate owns the whole
  // create-then-offer-to-import decision itself) can't also fire this session's own independent
  // change handling while generate's interactive prompts are still running. Without this, that
  // handling either queues a plain console.log print() in the middle of whatever line the user is
  // currently answering a generate prompt on (corrupting the terminal's own cursor tracking for
  // every redraw after it) or, with auto-deploy on, drives a second, concurrent readline question
  // on the same PromptSession - either way leaving this menu looking broken/unresponsive once
  // generate finishes. Not narrowed to just the entity generate is currently writing to - a whole-
  // run suppression is simpler and correct here, since generate already decides for itself what to
  // do with anything it just created (including offering to import it) - there's nothing left for
  // this session's own generic change detection to usefully add during that window.
  let generateRunning = false;

  // Pushes an existing record, or imports a brand-new one (no identifier yet) - decided fresh
  // here rather than at detection time, in case the file was already imported another way (e.g.
  // a `demo push --import` run from another terminal) by the time this actually runs.
  async function deployOne(change: PendingChange): Promise<void> {
    const { entity, baseFileName } = change;
    const key = pendingKey(entity, baseFileName);

    let record: Record<string, unknown>;
    try {
      record = await readEntityRecord(tenantDir, entity, baseFileName);
    } catch {
      printInfo(
        prompts,
        `"${recordLabel(entity, baseFileName)}" no longer exists - skipping.`
      );
      return;
    }

    if (validateMode === "on") {
      // Informational only - the full watched set, not just this file, so this never blocks the
      // deploy below. Skip config/tenant_tag are re-read fresh inside validateWatchedFiles.
      const findings = filterWarningFindings(
        await validateWatchedFiles(tenantDir, tenantsRoot, watchedEntityNames, userSchema)
      );
      if (findings.length > 0) {
        printInfo(prompts, "Validation findings across watched files:");
        for (const finding of findings) {
          prompts.print(
            LEVEL_COLOR[finding.level](
              `  [${finding.level.toUpperCase()}] ${finding.entityName} - ${finding.message}`
            )
          );
        }
      }
    } else if (validateMode === "block") {
      const allFindings = await validateChangedRecord(
        tenantDir,
        tenantsRoot,
        entity,
        record,
        userSchema
      );
      const findings = allFindings ? filterWarningFindings(allFindings) : null;

      if (findings && findings.length > 0) {
        printInfo(
          prompts,
          `"${recordLabel(entity, baseFileName)}" has validation findings - not deploying:`
        );
        for (const finding of findings) {
          prompts.print(
            LEVEL_COLOR[finding.level](
              `  [${finding.level.toUpperCase()}] ${finding.message}`
            )
          );
        }
        printIssue(
          prompts,
          `Fix the findings above and save "${recordLabel(entity, baseFileName)}" again to retry.`
        );
        return;
      }
    }

    try {
      if (!isExistingRecord(entity, record)) {
        markSelfWrite(key);
        const { filePath, published } = await importSingleFile(
          api,
          tenantDir,
          entity,
          baseFileName
        );
        printDone(prompts, `Imported ${filePath}`);
        if (entity.name === "action-modules" && published) {
          await reconcileAfterModulePublish(
            api,
            tenantDir,
            prompts,
            baseFileName,
            published,
            {
              skipConfirm: false,
            }
          );
        }
        if (entity.name === "actions" && published) {
          await reconcileActionTriggerBindings(api, tenantDir, prompts, baseFileName, {
            skipConfirm: false,
          });
        }
        return;
      }
      markSelfWrite(key);
      const { filePath, published } = await pushSingleFile(
        api,
        tenantDir,
        entity,
        baseFileName
      );
      printDone(prompts, `Pushed ${filePath}`);
      if (entity.name === "action-modules" && published) {
        await reconcileAfterModulePublish(
          api,
          tenantDir,
          prompts,
          baseFileName,
          published,
          {
            skipConfirm: false,
          }
        );
      }
      if (entity.name === "actions" && published) {
        await reconcileActionTriggerBindings(api, tenantDir, prompts, baseFileName, {
          skipConfirm: false,
        });
      }
    } catch (err) {
      if (err instanceof ManagementApiError && err.status === 404) {
        await confirmAndRemoveMissingRecord(prompts, tenantDir, entity, baseFileName);
        return;
      }
      // A long-running watch session should survive one failed deploy - the next change (or a
      // manual retry from the menu) gets another chance, instead of the whole session crashing.
      printIssue(
        prompts,
        `Deploy failed for "${recordLabel(entity, baseFileName)}": ${String(err)}`
      );
    }
  }

  function scheduleChange(entity: EntityDefinition, baseFileName: string): void {
    const key = pendingKey(entity, baseFileName);

    const existingTimer = timers.get(key);
    if (existingTimer) clearTimeout(existingTimer);

    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        void (async () => {
          if (consumeSelfWrite(key)) return;
          if (generateRunning) return;

          if (autoDeploy) {
            printInfo(
              prompts,
              `"${recordLabel(entity, baseFileName)}" changed - deploying...`
            );
            await deployOne({ entity, baseFileName });
            return;
          }
          pending.set(key, { entity, baseFileName });
          printInfo(
            prompts,
            `"${recordLabel(entity, baseFileName)}" changed - queued (${pending.size} pending).`
          );
        })();
      }, DEBOUNCE_MS)
    );
  }

  const watchers: FSWatcher[] = targets.map((target) =>
    // recursive: true is a no-op for a flat entity (no subdirectories to miss) and required for
    // a codeField entity, whose metadata.json/code.js live one directory down from here.
    watch(
      join(tenantDir, target.entity.name),
      { recursive: true },
      (_event, filename) => {
        if (!filename) return;
        const baseFileName = baseFileNameFromWatchEvent(target.entity, filename);
        if (!baseFileName) return;
        if (target.fileNames && !target.fileNames.has(baseFileName)) return;
        scheduleChange(target.entity, baseFileName);
      }
    )
  );

  async function deployPending(): Promise<void> {
    if (pending.size === 0) {
      printInfo(prompts, "Nothing pending to deploy.");
      return;
    }
    const changes = [...pending.values()];
    pending.clear();
    for (const change of changes) {
      await deployOne(change);
    }
  }

  // Runs the same flow as a standalone `generate` against the tenant already being watched -
  // reusing this session's own PromptSession. generateRunning stays
  // true for the whole run (see its own doc comment above) - a record this creates for an entity
  // already being watched still gets its own fs event, but this session's own change handling
  // ignores it rather than racing generate's own prompts/writes; declining generate's own "import
  // now?" prompt just leaves the new file for a later, manual "Deploy" from this same menu (or the
  // next edit that actually changes it) rather than this needing a separate path here.
  async function runGenerateMenu(): Promise<void> {
    generateRunning = true;
    try {
      await runGenerate(
        {
          tenant: tenantName,
          import: false,
          skipImport: false,
          blank: false,
        },
        prompts
      );
    } finally {
      generateRunning = false;
    }
  }

  printDone(
    prompts,
    `Watching ${watchedEntityNames.join(", ")} in ${tenantDir}` +
      (autoDeploy ? " (auto-deploy on)" : "") +
      ` (validate: ${validateMode.toUpperCase()})`
  );

  type MenuChoice =
    "deploy" | "toggle-auto-deploy" | "cycle-validate-mode" | "generate" | "quit";

  // Rebuilt on every redraw (menu() calls this itself, not just once up front) - otherwise
  // "Deploy" showing up the moment a change lands in `pending` would only ever update the pinned
  // label text, not the actual list of selectable options, leaving no way to pick it until the
  // menu happened to be re-entered from scratch.
  function buildMenuOptions(): SelectOption<MenuChoice>[] {
    const menuOptions: SelectOption<MenuChoice>[] = [];
    // "Deploy" only makes sense manually - never while auto-deploy already handles every
    // change itself, and never with nothing sitting in the queue to deploy.
    if (!autoDeploy && pending.size > 0) {
      menuOptions.push({ label: "Deploy", value: "deploy" });
    }
    menuOptions.push(
      {
        label: `Auto-deploy is ${autoDeploy ? "ON" : "OFF"}`,
        value: "toggle-auto-deploy",
      },
      {
        label: `Validate is ${validateMode.toUpperCase()}`,
        value: "cycle-validate-mode",
      },
      { label: "Generate", value: "generate" },
      { label: "Quit", value: "quit" }
    );
    return menuOptions;
  }

  for (;;) {
    const choice = await prompts.menu<MenuChoice>(
      () => `${pending.size} pending`,
      buildMenuOptions
    );

    if (choice === "quit") break;
    if (choice === "deploy") await deployPending();
    if (choice === "toggle-auto-deploy") {
      autoDeploy = !autoDeploy;
      printInfo(prompts, `Auto-deploy ${autoDeploy ? "enabled" : "disabled"}.`);
    }
    if (choice === "cycle-validate-mode") {
      validateMode = nextValidateMode(validateMode);
      printInfo(prompts, `Validate mode: ${validateMode.toUpperCase()}.`);
    }
    if (choice === "generate") await runGenerateMenu();
  }

  for (const timer of timers.values()) clearTimeout(timer);
  for (const timer of selfWriteTimers.values()) clearTimeout(timer);
  for (const watcher of watchers) watcher.close();
}

export function registerWatchCommand(program: Command): void {
  program
    .command("watch")
    .description("Watch local tenant config files and push changes as they're saved.")
    .option("--tenant <name>", "tenant directory name (skips interactive selection)")
    .option("--file <path...>", "watch only these files (prompts to choose if omitted)")
    .option("--entity <name...>", "watch only these entity types")
    .option(
      "--all",
      "watch every entity type that already has a local directory for this tenant",
      false
    )
    .option(
      "--skip-pull-prompt",
      "don't prompt to pull local files before watching starts",
      false
    )
    .option(
      "--validate-mode <mode>",
      '"off" (deploy without validating), "on" (validate the full watched set on every ' +
        'change and report findings, never blocking), or "block" (validate just the changed ' +
        "file and refuse to deploy it until it passes) - cycled from the idle menu too",
      "on"
    )
    .option(
      "--auto-deploy",
      "deploy each change immediately instead of queuing it for the idle menu's " +
        '"deploy" option',
      false
    )
    .action(async (options: WatchOptions) => {
      const prompts = new PromptSession();
      try {
        await runWatch(options, prompts);
      } finally {
        prompts.close();
      }
    });
}
