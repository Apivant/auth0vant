// Catches the case that broke `npx github:.../demo` once already: a file git tracks silently
// missing from what npm actually ships (no "files" field here, so publishing falls back to
// .gitignore/.npmignore rules - a rule meant for one directory can accidentally swallow a
// same-named directory elsewhere in the tree). Run after changing .gitignore, .npmignore, or
// package.json's "files" field.

import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

interface PackFileEntry {
  path: string;
}

interface PackResult {
  files: PackFileEntry[];
}

// npm never packs these regardless of .gitignore/.npmignore/"files" - not a bug to flag.
const ALWAYS_EXCLUDED_BASENAMES = new Set([
  ".gitignore",
  ".npmignore",
  ".npmrc",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml",
]);

function getTrackedFiles(): string[] {
  const output = execFileSync("git", ["ls-files"], { encoding: "utf8" });
  return (
    output
      .split("\n")
      .filter(Boolean)
      // Excludes files git still has in its index but that are no longer on disk (an uncommitted
      // deletion) - not something this check can or should weigh in on.
      .filter((file) => existsSync(file))
      .filter((file) => !ALWAYS_EXCLUDED_BASENAMES.has(file.split("/").pop() ?? file))
  );
}

function getPackedFiles(): string[] {
  const output = execFileSync("npm", ["pack", "--dry-run", "--json"], {
    encoding: "utf8",
  });
  const [result] = JSON.parse(output) as PackResult[];
  return result.files.map((file) => file.path);
}

function main(): void {
  const tracked = getTrackedFiles();
  const packed = new Set(getPackedFiles());
  const missing = tracked.filter((file) => !packed.has(file));

  if (missing.length > 0) {
    console.error("These git-tracked files would NOT be included in the npm package:\n");
    for (const file of missing) {
      console.error(`  ${file}`);
    }
    console.error(
      "\nCheck .gitignore and .npmignore for a pattern that matches more than you intended " +
        "(e.g. an unanchored directory name that also matches a nested source directory)."
    );
    process.exitCode = 1;
    return;
  }

  console.log(`All ${tracked.length} tracked files are included in the npm package.`);
}

main();
