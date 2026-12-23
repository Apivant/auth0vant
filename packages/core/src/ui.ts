import chalk from "chalk";
import { ManagementApiError } from "./management-api/api-client.js";

export function printBanner(): void {
  console.log();
  console.log(chalk.bold.cyanBright("Auth0 Demo CLI") + chalk.dim("  ·  init"));
  console.log(
    chalk.dim("Scaffold a new demo project and connect it to an Auth0 tenant.")
  );
  console.log(chalk.dim("─".repeat(64)));
}

// A preview of the whole checklist, printed once up front so the user knows what's coming before
// any prompts start. Steps are checked off as they complete via printStepDone, below.
export function printChecklistOverview(steps: string[]): void {
  console.log(chalk.bold("\nHere's what we'll do:"));
  steps.forEach((step, i) => console.log(chalk.dim(`  ${i + 1}. ${step}`)));
  console.log();
}

// The styled text printStepDone logs, factored out so anything that can't log straight to
// console (a PromptSession with an active pinned menu() line - see prompts.ts's own print(),
// and commands/watch.ts's prior local printDone, which duplicated this same chalk formatting
// before being pointed here instead) can still show the same "successful" styling through its
// own print() method rather than reinventing it.
export function formatStepDone(message: string): string {
  return `${chalk.green("✓")} ${message}`;
}

export function printStepDone(message: string): void {
  console.log(formatStepDone(message));
}

export function printStepInfo(message: string): void {
  console.log(chalk.dim(message));
}

export function printWarning(message: string): void {
  console.error(chalk.yellow(message));
}

// The one place an error that escaped all the way to the CLI boundary gets formatted for a human
// instead of printing as a raw stack trace - see bin/demo.ts's top-level catch. A
// ManagementApiError's own message already carries the path/status/API message together; this
// just adds whatever else the API sent back (errorCode, validation fields, etc.) below it.
export function printCliError(err: unknown): void {
  if (err instanceof ManagementApiError) {
    console.error(chalk.red(`✗ ${err.message}`));
    const extraData = Object.fromEntries(
      Object.entries(err.data ?? {}).filter(([key]) => key !== "message")
    );
    if (Object.keys(extraData).length > 0) {
      console.error(chalk.dim(JSON.stringify(extraData, null, 2)));
    }
    return;
  }

  if (err instanceof Error) {
    console.error(chalk.red(`✗ ${err.message}`));
    return;
  }

  console.error(chalk.red(`✗ ${String(err)}`));
}

// For "go do this in another tab before continuing" instructions - not a completed step, so it
// doesn't get a checkmark. Plain lines stay dim, same as printStepInfo; only the actual URL (once
// trimmed) gets color and an underline, so it reads as a link instead of blending in with the
// surrounding instructions.
export function printCallout(lines: string[]): void {
  console.log();
  lines.forEach((line) => {
    const style = line.trim().startsWith("http") ? chalk.cyan.underline : chalk.dim;
    console.log(style(line));
  });
  console.log();
}
