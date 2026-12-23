import { dirname, join } from "node:path";
import { mkdir, readdir, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { type PromptSession } from "auth0vant/packages/core/src/index.js";
import { ENTITY_REGISTRY, type EntityDefinition } from "./entityRegistry.js";
import { sortKeysDeep } from "./sortKeysDeep.js";

// Local-file I/O shared by both pull and push, so neither depends on the other - each builds on
// this the same way.

// Whether this entity's records keep a code sidecar next to their metadata (one named codeField -
// actions, action-modules, branding-ulp - or several, nestedCodeFields - prompts-partials) rather
// than being a flat <baseFileName>.json with everything inlined. Exported - watch.ts and
// watchEventFileName.ts need the same check and shouldn't each re-derive it. Note this doesn't by
// itself mean "lives in its own subdirectory" - see recordDirectory below for the one exception
// (a singleton skips the subdirectory entirely).
export function hasCodeSidecars(entity: EntityDefinition): boolean {
  return Boolean(entity.codeField || entity.nestedCodeFields || entity.codeMapPath);
}

// The directory a record's metadata file and any code sidecar(s) live in together - the entity's
// own top-level directory directly for a singleton (there's only ever one record, so a
// baseFileName-named subdirectory under it would just be one more layer with nothing to
// disambiguate - see branding-ulp), or <entity.name>/<baseFileName>/ for a normal multi-record
// codeField/nestedCodeFields entity (actions, prompts-partials), where several different records
// need their own directory to avoid colliding with each other's sidecars. Only meaningful for a
// hasCodeSidecars entity - a plain entity (clients) has no shared directory, just its own flat
// <baseFileName>.json.
function recordDirectory(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): string {
  return entity.isSingleton
    ? join(tenantDir, entity.name)
    : join(tenantDir, entity.name, baseFileName);
}

// Same as recordDirectory, but tenantDir-relative - used to build the sidecar file's own path for
// writeEntityRecord's codeField case (no longer stored in the JSON itself, see writeEntityRecord's
// own comment) and as what a nestedCodeFields leaf's JSON value still is stored as (see
// writeNestedCodeFields below) - a plain string value distinguishing which on-disk file each of a
// record's several leaves maps to, unlike a codeField entity's one single, implied "code.js".
function recordDirectoryRelative(entity: EntityDefinition, baseFileName: string): string {
  return entity.isSingleton ? `./${entity.name}` : `./${entity.name}/${baseFileName}`;
}

// Where a record's own metadata file lives. A plain entity (clients) is a flat
// <entity.name>/<baseFileName>.json. An entity with code sidecars (see hasCodeSidecars) keeps its
// metadata next to its sidecar(s) as a self-contained unit (matching the convention `generate`'s
// action handler's own *template* directories already use - metadata.json + code.js together) -
// named "metadata.json" when several records share the entity's directory and need their own
// subdirectory to tell them apart (actions, action-modules, prompts-partials), or
// "<baseFileName>.json" sitting flat when there's only ever one record at all (a singleton -
// branding-ulp), same naming convention a plain entity's own flat file already uses, just with a
// sidecar next to it instead of everything inlined.
export function metadataFilePath(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): string {
  if (!hasCodeSidecars(entity)) {
    return join(tenantDir, entity.name, `${baseFileName}.json`);
  }
  const dir = recordDirectory(tenantDir, entity, baseFileName);
  return entity.isSingleton
    ? join(dir, `${baseFileName}.json`)
    : join(dir, "metadata.json");
}

// The extension every code sidecar for this entity is written with - ".js" by default
// (actions/action-modules), ".liquid" for Liquid-templated entities (branding-ulp,
// prompts-partials).
function sidecarExtension(entity: EntityDefinition): string {
  return entity.codeFileExtension ?? ".js";
}

// The sidecar's own filename - "code.js" for actions/action-modules (entity.codeField "code",
// entity.codeFileExtension left at its ".js" default), "body.liquid" for branding-ulp (codeField
// "body", codeFileExtension ".liquid"). codeSidecarBaseName overrides the base name when set
// (only "pages" does - "error-page.liquid" rather than "html.liquid", see its own doc comment in
// entityRegistry.ts) - every other entity leaves it unset, so this falls back to codeField itself.
function codeSidecarFileName(entity: EntityDefinition): string {
  return `${entity.codeSidecarBaseName ?? entity.codeField}${sidecarExtension(entity)}`;
}

// Recursively writes every string leaf under `value` to its own sidecar file, named by its own
// path through the object (e.g. a prompt record's `login.form-content-end` becomes
// "login/form-content-end.liquid"), and returns the same shape with each leaf replaced by its
// tenantDir-relative path - same "written for human readability (git diffs, etc.), never read
// back" reasoning as the single-field codeField case above (see readNestedCodeFieldsTree for why
// reading instead walks the directory directly). Used only for nestedCodeFields entities
// (prompts-partials), where one record can hold several independent Liquid strings nested two
// levels deep (screen, then insertion point) - not just the one codeField handles.
async function writeNestedCodeFields(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string,
  value: unknown,
  pathSegments: string[]
): Promise<unknown> {
  if (typeof value === "string") {
    const relativePath = `${recordDirectoryRelative(entity, baseFileName)}/${pathSegments.join("/")}${sidecarExtension(entity)}`;
    const absolutePath = join(tenantDir, relativePath);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, value);
    return relativePath;
  }

  if (value && typeof value === "object" && !Array.isArray(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      result[key] = await writeNestedCodeFields(tenantDir, entity, baseFileName, child, [
        ...pathSegments,
        key,
      ]);
    }
    return result;
  }

  return value; // not a code leaf (e.g. a non-string field) - left as-is
}

// Rebuilds a nestedCodeFields record's fields from the real sidecar files on disk, recursing into
// subdirectories (screens) and reading matching-extension files (insertion points) - deliberately
// never trusting metadata.json's own stored paths/structure for this, same reasoning as the
// single-field codeField case: a directory someone renamed or restructured by hand stays the
// source of truth. Matches buildPromptPartials.ts's own approach of scanning the Liquid files
// directly rather than reading back any previously generated JSON.
async function readNestedCodeFieldsTree(
  dir: string,
  extension: string
): Promise<Record<string, unknown>> {
  const entries = await readdir(dir, { withFileTypes: true });
  const result: Record<string, unknown> = {};
  for (const entry of entries) {
    if (entry.isDirectory()) {
      result[entry.name] = await readNestedCodeFieldsTree(
        join(dir, entry.name),
        extension
      );
      continue;
    }
    if (!entry.name.endsWith(extension)) continue; // e.g. metadata.json itself
    const key = entry.name.slice(0, -extension.length);
    result[key] = await readFile(join(dir, entry.name), "utf-8");
  }
  return result;
}

// Navigates `record` by a dotted path (e.g. ["options", "customScripts"]), returning the plain
// object found there, or undefined if any segment along the way is missing or isn't itself a
// plain object - shared by writeCodeMapFields/readCodeMapFields below.
function getAtPath(
  record: Record<string, unknown>,
  path: readonly string[]
): Record<string, unknown> | undefined {
  let current: unknown = record;
  for (const segment of path) {
    if (!current || typeof current !== "object" || Array.isArray(current))
      return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return current && typeof current === "object" && !Array.isArray(current)
    ? (current as Record<string, unknown>)
    : undefined;
}

// Returns `record` with `replacement` spliced in at `path`, shallow-copying only the objects
// actually along that path - every other branch of the record is untouched, same "don't mutate
// the caller's record" reasoning as every other write-path helper in this file.
function withAtPath(
  record: Record<string, unknown>,
  path: readonly string[],
  replacement: Record<string, unknown>
): Record<string, unknown> {
  if (path.length === 0) return replacement;
  const [head, ...rest] = path;
  const child = record[head];
  const childObject =
    child && typeof child === "object" && !Array.isArray(child)
      ? (child as Record<string, unknown>)
      : {};
  return { ...record, [head]: withAtPath(childObject, rest, replacement) };
}

// Writes every string-valued entry of the sub-object at entity.codeMapPath (e.g. a database
// connection's options.customScripts) to its own sidecar file next to metadata.json, replacing
// each entry with a path relative to the record's own directory ("./login.js") - not
// tenantDir-relative, matching auth0-deploy-cli's own customScripts convention exactly (see
// entityRegistry.ts's own comment on codeMapPath for why this has to match). A record with
// nothing at that path (e.g. a database connection with no custom scripts configured) passes
// through unchanged - there's nothing to sidecar.
async function writeCodeMapFields(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string,
  record: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const path = entity.codeMapPath as readonly string[];
  const codeMap = getAtPath(record, path);
  if (!codeMap) return record;

  const dir = recordDirectory(tenantDir, entity, baseFileName);
  const extension = sidecarExtension(entity);
  const replaced: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(codeMap)) {
    if (typeof value !== "string") {
      replaced[key] = value;
      continue;
    }
    const sidecarFileName = `${key}${extension}`;
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, sidecarFileName), value);
    replaced[key] = `./${sidecarFileName}`;
  }

  return withAtPath(record, path, replaced);
}

// Resolves entity.codeMapPath's own sub-object back to real inline source before returning -
// mirrors validate/entity-handlers/databases/index.ts's own pre-existing resolution (built before
// this entity existed). Only a "./"-prefixed value is resolved to a sidecar file; anything else
// (e.g. hand-authored inline content with no external file) is left as-is, same convention that
// reader already uses.
async function readCodeMapFields(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string,
  record: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const path = entity.codeMapPath as readonly string[];
  const codeMap = getAtPath(record, path);
  if (!codeMap) return record;

  const dir = recordDirectory(tenantDir, entity, baseFileName);
  const resolved: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(codeMap)) {
    resolved[key] =
      typeof value === "string" && value.startsWith("./")
        ? await readFile(join(dir, value), "utf-8")
        : value;
  }

  return withAtPath(record, path, resolved);
}

// True when `value` (or anything nested under it) is a real inline-source string - what tells a
// nestedCodeFields record apart from one that's been cleared out entirely (every screen/insertion
// point removed), which writeEntityRecord treats as "nothing left to show locally" rather than
// writing an empty metadata.json. Any string counts, even "" - an explicit (if blank) value is
// still a configured insertion point, not an absent one.
function hasAnyCodeContent(value: unknown): boolean {
  if (typeof value === "string") return true;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.values(value).some(hasAnyCodeContent);
  }
  return false;
}

// Whether the local file already on disk at `filePath` (if any) currently has entity.codeField as
// a property - what writeEntityRecord below uses to decide whether to keep writing that property
// back (as a path breadcrumb) or continue omitting it, per file: a record's own choice, once made
// (by hand, or by whatever wrote it last), sticks on every later write rather than this module
// silently introducing or deleting the property out from under it. A record with no file there yet
// (brand new - generate's own output, or a fresh `pull`/import's first write) reads as "not
// defined", so it starts out without the property, matching generate's own output (see
// generate/entity-handlers/actions.ts, actionModules.ts).
async function existingFileHasCodeProperty(
  filePath: string,
  codeField: string
): Promise<boolean> {
  try {
    const existing = JSON.parse(await readFile(filePath, "utf-8")) as Record<
      string,
      unknown
    >;
    return typeof existing[codeField] === "string";
  } catch {
    return false; // no file there yet, or not valid JSON - either way, nothing to "keep"
  }
}

// A record's filename is set once, the first time it's written locally, and never changes after
// that - entity.fileName(record) (a client's .name, say) only runs on that first write. Every
// later write passes `previousBaseFileName` so the record keeps living at the same path no matter
// what its own content (e.g. name) does afterward - file and field are deliberately decoupled in
// both directions: renaming the field doesn't move the file, and renaming the file doesn't touch
// the field.
//
// When entity.codeField is set (actions, action-modules), that field's value is the Management
// API's real inline source - too large and too code-like to want reviewing as a JSON string. It's
// written out to a sidecar file next to metadata.json instead (same directory - see
// metadataFilePath/recordDirectory above). The JSON itself doesn't *need* that field at all - the
// sidecar file's own location, derived from entity.name/baseFileName, is enough on its own (see
// readEntityRecord, which always derives it this way, never trusting a stored path) - but a local
// file that already keeps the property as a human-readable path breadcrumb keeps getting it
// written back that way; only a file that never had it stays without one (confirmed with the
// user, 2026-12-12 and 2026-12-13: existing per-file convention wins either way, rather than this
// module unilaterally adding or stripping it).
export async function writeEntityRecord(
  tenantDir: string,
  entity: EntityDefinition,
  record: Record<string, unknown>,
  previousBaseFileName?: string
): Promise<string> {
  const baseFileName = previousBaseFileName ?? entity.fileName(record);
  const filePath = metadataFilePath(tenantDir, entity, baseFileName);

  // A nestedCodeFields record with nothing left under it (every screen/insertion point cleared,
  // whether by emptying every local file before a push or by a pull that comes back empty) gets
  // its whole directory removed instead of a lingering metadata.json with no real content - so the
  // local tree only ever shows a directory for a partial that's actually configured.
  if (
    entity.nestedCodeFields &&
    !Object.entries(record).some(
      ([key, value]) => key !== entity.identifierField && hasAnyCodeContent(value)
    )
  ) {
    await rm(recordDirectory(tenantDir, entity, baseFileName), {
      recursive: true,
      force: true,
    });
    return filePath;
  }

  await mkdir(dirname(filePath), { recursive: true });

  let toWrite = record;
  if (entity.codeField && typeof record[entity.codeField] === "string") {
    const relativePath = `${recordDirectoryRelative(entity, baseFileName)}/${codeSidecarFileName(entity)}`;
    await writeFile(join(tenantDir, relativePath), record[entity.codeField] as string);

    const keepCodeProperty = await existingFileHasCodeProperty(
      filePath,
      entity.codeField
    );
    if (keepCodeProperty) {
      toWrite = { ...record, [entity.codeField]: relativePath };
    } else {
      const { [entity.codeField]: _code, ...rest } = record;
      toWrite = rest;
    }
  } else if (entity.nestedCodeFields) {
    const sidecarred: Record<string, unknown> = {};
    for (const [key, fieldValue] of Object.entries(record)) {
      sidecarred[key] =
        key === entity.identifierField
          ? fieldValue
          : await writeNestedCodeFields(tenantDir, entity, baseFileName, fieldValue, [
              key,
            ]);
    }
    toWrite = sidecarred;
  } else if (entity.codeMapPath) {
    toWrite = await writeCodeMapFields(tenantDir, entity, baseFileName, record);
  }

  await writeFile(filePath, JSON.stringify(sortKeysDeep(toWrite), null, 2) + "\n");
  return filePath;
}

// Which local file (if any) already represents each remote id, keyed by identifierField - built
// once up front so a bulk pull can keep every existing record at its current filename (see
// writeEntityRecord above) instead of re-deriving it from the freshly pulled content. A singleton
// has no identifierField (and callers never need an id-to-filename map for one - there's only ever
// one file), so this just returns empty rather than ever being meaningfully called for one.
export async function localRecordsById(
  tenantDir: string,
  entity: EntityDefinition
): Promise<Map<string, string>> {
  const byId = new Map<string, string>();
  if (!entity.identifierField) return byId;

  for (const baseFileName of await localFileNames(tenantDir, entity)) {
    let record: Record<string, unknown>;
    try {
      record = JSON.parse(
        await readFile(metadataFilePath(tenantDir, entity, baseFileName), "utf-8")
      ) as Record<string, unknown>;
    } catch {
      continue; // not valid JSON - not a record we can key by id, leave it out
    }

    const id = record[entity.identifierField];
    if (typeof id === "string") byId.set(id, baseFileName);
  }

  return byId;
}

// Resolves entity.codeField back to real inline source before returning, when set - derived
// purely from entity.name/baseFileName (the same inputs metadataFilePath/writeEntityRecord use),
// never from metadata.json itself: the sidecar file's existence is the only signal needed, so
// metadata.json doesn't need a codeField property at all (confirmed with the user, 2026-12-12) -
// and when one is present anyway (an older file, or one hand-edited to point somewhere stale),
// its value is ignored rather than trusted, same reasoning as always: a directory someone renamed
// by hand (e.g. `mv`) stays correct either way, since nothing needs a stored string to stay in
// sync with it. Every caller (push, import, pull's existing-file check) gets a record ready to
// send straight to the Management API, never needing to know the code field was ever anything but
// a plain string.
export async function readEntityRecord(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<Record<string, unknown>> {
  const filePath = metadataFilePath(tenantDir, entity, baseFileName);
  const record = JSON.parse(await readFile(filePath, "utf-8")) as Record<string, unknown>;

  if (entity.codeField) {
    const codePath = join(
      recordDirectory(tenantDir, entity, baseFileName),
      codeSidecarFileName(entity)
    );
    const code = await readFile(codePath, "utf-8").catch((err) => {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw err;
    });
    if (code !== undefined) record[entity.codeField] = code;
  } else if (entity.nestedCodeFields) {
    const baseDir = recordDirectory(tenantDir, entity, baseFileName);
    const tree = await readNestedCodeFieldsTree(baseDir, sidecarExtension(entity));
    return entity.identifierField && typeof record[entity.identifierField] === "string"
      ? { [entity.identifierField]: record[entity.identifierField], ...tree }
      : tree;
  } else if (entity.codeMapPath) {
    return readCodeMapFields(tenantDir, entity, baseFileName, record);
  }

  return record;
}

// Removes a local record's file(s) from disk - a flat <entity>/<baseFileName>.json, or (for a
// codeField/nestedCodeFields entity) the whole record directory (recordDirectory above), metadata
// and code sidecar(s) together - which for a singleton is the entity's own top-level directory,
// since that's all it ever holds. Shared by confirmAndRemoveMissingRecord (below) and `delete`'s
// own deleteEntity.ts, which call this once a removal is already decided rather than duplicating
// the flat-file-vs-directory branch themselves.
export async function removeLocalRecord(
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<void> {
  if (hasCodeSidecars(entity)) {
    await rm(recordDirectory(tenantDir, entity, baseFileName), {
      recursive: true,
      force: true,
    });
  } else {
    await unlink(join(tenantDir, entity.name, `${baseFileName}.json`));
  }
}

// Called when a 404 reveals a local file's record no longer exists on the tenant - asks before
// deleting, since unlike every other local-file write in this module, this one discards work
// instead of refreshing or replacing it. Returns whether it was actually deleted, so a caller
// looping over several of these can report what it did.
export async function confirmAndRemoveMissingRecord(
  prompts: PromptSession,
  tenantDir: string,
  entity: EntityDefinition,
  baseFileName: string
): Promise<boolean> {
  const label = hasCodeSidecars(entity)
    ? entity.isSingleton
      ? `${entity.name}/`
      : `${entity.name}/${baseFileName}/`
    : `${entity.name}/${baseFileName}.json`;
  const confirmed = await prompts.confirm(
    `"${label}" no longer exists on the tenant - delete the local file${hasCodeSidecars(entity) ? "s" : ""}?`
  );
  if (confirmed) {
    await removeLocalRecord(tenantDir, entity, baseFileName);
  }
  return confirmed;
}

async function readSubdirectoryNames(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

async function readFileNames(dir: string): Promise<string[]> {
  try {
    return await readdir(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

// Which registered entity types already have a directory for this tenant - what "pull --local"
// pulls, and what a bare `pull`'s "specific entity" prompt offers to pick an entity from.
export async function localEntityNames(tenantDir: string): Promise<string[]> {
  const subdirectories = new Set(await readSubdirectoryNames(tenantDir));
  return ENTITY_REGISTRY.map((entity) => entity.name).filter((name) =>
    subdirectories.has(name)
  );
}

// A multi-record entity with code sidecars stores its records as subdirectories
// (<entity.name>/<baseFileName>/metadata.json), not flat files, so the directory name itself is
// the baseFileName - nothing to strip. A singleton codeField entity (branding-ulp) has no such
// subdirectory at all (see recordDirectory above) - its one metadata file sits flat, named by its
// own fixed baseFileName, same as any other flat entity's own file, so the usual "strip .json"
// branch below already finds it correctly with no special-casing needed.
export async function localFileNames(
  tenantDir: string,
  entity: EntityDefinition
): Promise<string[]> {
  const dir = join(tenantDir, entity.name);
  if (hasCodeSidecars(entity) && !entity.isSingleton) {
    return readSubdirectoryNames(dir);
  }

  const entries = await readFileNames(dir);
  return entries
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -".json".length));
}
