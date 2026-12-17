import { strict as assert } from "node:assert";
import { relative, sep } from "node:path";

export interface FileTarget {
  tenantName: string;
  entityName: string;
  // Without the .json extension - matches EntityDefinition.fileName's own output, so a re-pulled
  // record can be written back to the exact same path it was read from.
  baseFileName: string;
}

// An entity with a codeField (actions, action-modules) stores a record one directory deeper -
// <entity>/<baseFileName>/metadata.json, with its code alongside as a sidecar code.js - see
// localEntityFiles.ts's metadataFilePath. Either file inside that directory names the same
// record.
const NESTED_LEAF_FILE_NAMES = new Set(["metadata.json", "code.js"]);

// Takes absolute paths so the caller (which already knows the cwd/tenants root) owns resolving
// a --file flag's value - this just works out which tenant/entity/file that path refers to.
export function resolveFileTarget(
  absoluteFilePath: string,
  absoluteTenantsRoot: string
): FileTarget {
  const relativePath = relative(absoluteTenantsRoot, absoluteFilePath);
  const segments = relativePath.split(sep);
  assert(
    (segments.length === 3 || segments.length === 4) && !segments.includes(".."),
    `--file must point to a file directly inside a tenant's entity directory ` +
      `(tenants/<tenant>/<entity>/<file>.json, or tenants/<tenant>/<entity>/<file>/metadata.json ` +
      `or code.js for an entity whose code lives in its own sidecar file) - ` +
      `got "${absoluteFilePath}"`
  );

  const [tenantName, entityName] = segments;

  if (segments.length === 4) {
    const [, , baseFileName, leafFileName] = segments;
    assert(
      NESTED_LEAF_FILE_NAMES.has(leafFileName),
      `--file must point to a metadata.json or code.js file - got "${leafFileName}"`
    );
    return { tenantName, entityName, baseFileName };
  }

  const [, , fileName] = segments;
  assert(
    fileName.endsWith(".json"),
    `--file must point to a .json file - got "${fileName}"`
  );

  return { tenantName, entityName, baseFileName: fileName.slice(0, -".json".length) };
}
