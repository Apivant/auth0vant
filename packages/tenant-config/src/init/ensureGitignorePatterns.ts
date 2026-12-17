import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Every tenant's own secrets live in files committing would leak: .env (M2M client
// id/secret) and .management-token.json (a cached Management API token - see
// bootstrapTenant.ts's createFileCache). node_modules is included too, same baseline every
// scaffolded Node project needs.
const REQUIRED_GITIGNORE_PATTERNS = [
  "node_modules",
  "tenants/*/.env",
  "tenants/*/.management-token.json",
];

export type EnsureGitignorePatternsResult = "created" | "updated" | "exists";

// Unlike the other scaffolded files (serve.ts, package.json, ...), a .gitignore that's merely
// "already there" isn't necessarily safe to leave alone - a starter template or `git init` often
// leaves one behind with just "node_modules", missing the secret-file patterns entirely. So this
// appends whatever's missing to an existing file instead of skipping it outright (writeFileIfMissing's
// own behavior), while still never touching a line that's already there - a project that already
// covers these some other way (e.g. a broader "*.env") is left exactly as it is.
export async function ensureGitignorePatterns(
  projectDir: string
): Promise<EnsureGitignorePatternsResult> {
  const gitignorePath = join(projectDir, ".gitignore");

  let existing: string | undefined;
  try {
    existing = await readFile(gitignorePath, "utf-8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }

  if (existing === undefined) {
    await writeFile(gitignorePath, REQUIRED_GITIGNORE_PATTERNS.join("\n") + "\n");
    return "created";
  }

  const existingLines = new Set(existing.split("\n").map((line) => line.trim()));
  const missing = REQUIRED_GITIGNORE_PATTERNS.filter(
    (pattern) => !existingLines.has(pattern)
  );
  if (missing.length === 0) return "exists";

  const separator = existing.endsWith("\n") ? "" : "\n";
  await writeFile(
    gitignorePath,
    `${existing}${separator}\n# Added by \`demo init\` - keep tenant secrets out of version control\n${missing.join("\n")}\n`
  );
  return "updated";
}
