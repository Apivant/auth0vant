import { strict as assert } from "node:assert";

export interface SourcePackageJson {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

const MODULE_NAME = "auth0vant";

// This repo's own dependency versions are the single source of truth for what a scaffolded
// project needs to run serve.ts - kept here instead of duplicated as a second set of hardcoded
// version strings that could silently drift out of sync.
const DEPENDENCY_KEYS = ["express", "express-session", "zod", "dotenv"];
const DEV_DEPENDENCY_KEYS = [
  "@types/express",
  "@types/express-session",
  "@tsconfig/node22",
  "tsx",
];
// So the generated eslint.config.js (buildProjectEslintConfig.ts) actually has something
// to run with - `npx eslint .` or an editor's ESLint extension. These are this repo's own
// runtime dependencies (not devDependencies), since `demo validate` uses them as libraries.
const ESLINT_DEV_DEPENDENCY_KEYS = ["eslint", "eslint-plugin-security"];

// Update if this repo ever moves to a different GitHub owner/org.
const GITHUB_MODULE = `github:Apivant/${MODULE_NAME}#main`;

function pick(source: Record<string, string>, keys: string[]): Record<string, string> {
  return Object.fromEntries(
    keys.map((key) => {
      assert(source[key], `Expected ${MODULE_NAME}'s package.json to list "${key}"`);
      return [key, source[key]];
    })
  );
}

export function buildProjectPackageJson(rootPackageJson: SourcePackageJson): string {
  const packageJson = {
    type: "module",
    scripts: {
      "start": "tsx ./serve.ts",
      // Every demo.ts subcommand bin/demo.ts registers, in that same order - keep this list in
      // sync with it rather than picking a curated subset.
      "init": `tsx node_modules/${MODULE_NAME}/bin/demo.ts init`,
      "clone": `tsx node_modules/${MODULE_NAME}/bin/demo.ts clone`,
      "validate": `tsx node_modules/${MODULE_NAME}/bin/demo.ts validate`,
      "validate-list": `tsx node_modules/${MODULE_NAME}/bin/demo.ts validate-list`,
      "pull": `tsx node_modules/${MODULE_NAME}/bin/demo.ts pull`,
      "generate": `tsx node_modules/${MODULE_NAME}/bin/demo.ts generate`,
      "push": `tsx node_modules/${MODULE_NAME}/bin/demo.ts push`,
      "report": `tsx node_modules/${MODULE_NAME}/bin/demo.ts report`,
      "watch": `tsx node_modules/${MODULE_NAME}/bin/demo.ts watch`,
      "fix": `tsx node_modules/${MODULE_NAME}/bin/demo.ts fix`,
      "delete": `tsx node_modules/${MODULE_NAME}/bin/demo.ts delete`,
      "bulk-import": `tsx node_modules/${MODULE_NAME}/bin/demo.ts bulk-import`,
      // Runs the generated jest.config.js's Action and database connection script smoke tests.
      "test": "jest",
      // Switches which auth0vant this project runs against, with no
      // release/version/publish step either way. "local" (the default below) is a sibling
      // checkout, for developing against local edits to it. "remote" installs from its main
      // branch directly, so a push there can reach a deploy on its next build - run it before
      // the deploy's own `npm install` (which installs everything else).
      "modules:local": `npm install ${MODULE_NAME}@file:../${MODULE_NAME}`,
      "modules:remote": `npm install ${MODULE_NAME}@${GITHUB_MODULE}`,
      "build:deploy": "npm run modules:remote && npm install",
      "start:deploy": "npm start -- --tenant tenant-dev",
    },
    dependencies: {
      [MODULE_NAME]: GITHUB_MODULE,
      ...pick(rootPackageJson.dependencies, DEPENDENCY_KEYS),
    },
    devDependencies: {
      // Not one of this repo's own dependencies (it shares a single install's node_modules,
      // where @types/node only ever comes in transitively) - a scaffolded project is a separate
      // npm install and needs it directly.
      "@types/node": "^26.0.0",
      // Likewise not one of this repo's own dependencies - no Action/database connection script
      // smoke tests exist at the repo root to run it against - but the generated jest.config.js
      // needs it directly to run a scaffolded project's own tenants/<tenant>/actions/ and
      // tenants/<tenant>/database-connections/ tests.
      "jest": "^30.5.2",
      // Auth0's own official per-trigger Action types and test harness (getDefaultArguments(),
      // loadAction()) - still tagged "beta" upstream, so its API may shift between versions. See
      // packages/tenant-config/README.md for the trigger-id-to-subpath table.
      "@auth0/actions": "^0.37.0",
      ...pick(rootPackageJson.devDependencies, DEV_DEPENDENCY_KEYS),
      ...pick(rootPackageJson.dependencies, ESLINT_DEV_DEPENDENCY_KEYS),
    },
  };
  return JSON.stringify(packageJson, null, 2) + "\n";
}
