import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: ["auth0-deploy-cli/**", "node_modules/**"],
    // Several entities/commands call console.log/console.error directly (generate handlers,
    // push.ts's reporting) - "passed-only" keeps that noise out of a clean run, but still shows it
    // for a failing test, where it's often exactly the clue needed.
    silent: "passed-only",
  },
});
