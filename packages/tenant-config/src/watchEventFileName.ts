import { sep } from "node:path";
import type { EntityDefinition } from "./entityRegistry.js";
import { hasCodeSidecars } from "./localEntityFiles.js";

// A codeField/nestedCodeFields/codeMapPath entity (actions, action-modules, branding-ulp,
// prompts-partials, database-connections) stores a record one (or more) directories deeper than
// other entities -
// <baseFileName>/metadata.json, with its code alongside as one or more sidecar files - see
// localEntityFiles.ts's metadataFilePath/writeNestedCodeFields. A singleton (branding-ulp) is the
// one exception - its metadata/sidecar sit directly in the watched entity directory, zero levels
// deep, since there's only ever one record (see recordDirectory there). fs.watch's own `filename`
// is relative to the watched entity directory, so this works out which record (if any) a raw
// watch event belongs to either way. Returns undefined for an event that isn't one of this
// entity's own record files.
export function baseFileNameFromWatchEvent(
  entity: EntityDefinition,
  filename: string
): string | undefined {
  if (!hasCodeSidecars(entity)) {
    return filename.endsWith(".json") ? filename.slice(0, -".json".length) : undefined;
  }

  if (entity.isSingleton) {
    const baseFileName = entity.fileName({});
    if (entity.codeField) {
      const sidecarFileName = `${entity.codeSidecarBaseName ?? entity.codeField}${entity.codeFileExtension ?? ".js"}`;
      return filename === `${baseFileName}.json` || filename === sidecarFileName
        ? baseFileName
        : undefined;
    }
    // No singleton entity combines isSingleton with nestedCodeFields today, but handled the same
    // way as the non-singleton case below (minus the baseFileName segment) for consistency.
    if (filename === `${baseFileName}.json`) return baseFileName;
    const extension = entity.codeFileExtension ?? ".js";
    return filename.endsWith(extension) ? baseFileName : undefined;
  }

  const [baseFileName, ...rest] = filename.split(sep);

  if (entity.codeField) {
    // Exactly one level deep: <baseFileName>/metadata.json or <baseFileName>/<sidecar file name>
    // (e.g. "code.js", or "body.liquid" for branding-ulp's own codeFileExtension).
    if (rest.length !== 1) return undefined;
    const sidecarFileName = `${entity.codeSidecarBaseName ?? entity.codeField}${entity.codeFileExtension ?? ".js"}`;
    return rest[0] === "metadata.json" || rest[0] === sidecarFileName
      ? baseFileName
      : undefined;
  }

  // nestedCodeFields/codeMapPath: metadata.json lives directly under <baseFileName>/, but its
  // sidecars have no one fixed name (nestedCodeFields' can be arbitrarily deep -
  // <baseFileName>/<screen>/<insertion-point>.liquid; codeMapPath's sit flat but keyed dynamically -
  // <baseFileName>/<script-name>.js) - matched by extension instead.
  if (rest.length === 0) return undefined;
  if (rest.length === 1 && rest[0] === "metadata.json") return baseFileName;
  const extension = entity.codeFileExtension ?? ".js";
  return rest[rest.length - 1].endsWith(extension) ? baseFileName : undefined;
}
