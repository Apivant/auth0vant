import { describe, expect, it } from "vitest";
import { buildProjectPackageJson } from "./buildProjectPackageJson.js";

const rootPackageJson = {
  dependencies: {
    "express": "^5.2.1",
    "express-session": "^1.19.0",
    "zod": "^4.4.3",
    "dotenv": "^17.4.2",
    "some-other-dep": "^1.0.0",
    "eslint": "^9.0.0",
    "eslint-plugin-security": "^4.2.1",
  },
  devDependencies: {
    "@types/express": "^5.0.6",
    "@types/express-session": "^1.19.0",
    "@tsconfig/node22": "^22.0.5",
    "tsx": "^4.0.0",
    "typescript": "^5.0.0",
  },
};

describe("buildProjectPackageJson", () => {
  it("carries this repo's own dependency versions into the scaffolded package.json", () => {
    const result = JSON.parse(buildProjectPackageJson(rootPackageJson));

    expect(result.dependencies).toEqual({
      "auth0vant": "github:Apivant/auth0vant#main",
      "express": "^5.2.1",
      "express-session": "^1.19.0",
      "zod": "^4.4.3",
      "dotenv": "^17.4.2",
    });
    expect(result.devDependencies).toMatchObject({
      "@types/express": "^5.0.6",
      "@types/express-session": "^1.19.0",
      "@tsconfig/node22": "^22.0.5",
      "tsx": "^4.0.0",
      "eslint": "^9.0.0",
      "eslint-plugin-security": "^4.2.1",
      "jest": "^30.5.2",
      "@auth0/actions": "^0.37.0",
    });
    expect(result.type).toBe("module");
    expect(result.scripts).toEqual({
      "start": "tsx ./serve.ts",
      "init": "tsx node_modules/auth0vant/bin/demo.ts init",
      "clone": "tsx node_modules/auth0vant/bin/demo.ts clone",
      "validate": "tsx node_modules/auth0vant/bin/demo.ts validate",
      "validate-list":
        "tsx node_modules/auth0vant/bin/demo.ts validate-list",
      "pull": "tsx node_modules/auth0vant/bin/demo.ts pull",
      "generate": "tsx node_modules/auth0vant/bin/demo.ts generate",
      "push": "tsx node_modules/auth0vant/bin/demo.ts push",
      "report": "tsx node_modules/auth0vant/bin/demo.ts report",
      "watch": "tsx node_modules/auth0vant/bin/demo.ts watch",
      "fix": "tsx node_modules/auth0vant/bin/demo.ts fix",
      "delete": "tsx node_modules/auth0vant/bin/demo.ts delete",
      "bulk-import": "tsx node_modules/auth0vant/bin/demo.ts bulk-import",
      "test": "jest",
      "modules:local":
        "npm install auth0vant@file:../auth0vant",
      "modules:remote":
        "npm install auth0vant@github:Apivant/auth0vant#main",
      "build:deploy": "npm run modules:remote && npm install",
      "start:deploy": "npm start -- --tenant tenant-dev",
    });
  });

  it("throws if this repo's own package.json is missing a dependency the scaffold needs", () => {
    const missingExpress = {
      dependencies: {
        ...rootPackageJson.dependencies,
        express: undefined as unknown as string,
      },
      devDependencies: rootPackageJson.devDependencies,
    };

    expect(() => buildProjectPackageJson(missingExpress)).toThrow(/express/);
  });
});
