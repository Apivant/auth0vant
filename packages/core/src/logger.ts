// Gated on AUTH0_LOG=debug, set as a one-off runtime flag when invoking a command (see the root
// README's "Debug logging") - not read from any tenant's .env or .auth0vant.json. For low-level
// detail that would just be noise most of the time (e.g. which fields a read/write stripped),
// useful when actually debugging. Anything a human should see regardless (a command's own
// progress, a file it's about to overwrite or delete) stays a plain console.log/ui.ts helper, not
// this - this is only for the "noisy if always on" tier.
import chalk from "chalk";

export function debugLog(message: string): void {
  if (process.env.AUTH0_LOG === "debug") {
    console.log(chalk.gray(message));
  }
}
