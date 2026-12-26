import { c, cross, parseFlags, startSpinner } from "../ui";
import { loadConfig } from "../../engine/config";
import { runSync } from "../../sync/sync";
import { printSummary } from "./report";
import { recordSyncFailure, recordSyncHistory } from "../history";

export async function commandSync(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const dryRun = flags["dry-run"] === true;

  const config = await loadConfig();
  console.log(c.bold(`  Ob-host ${dryRun ? "sync --dry-run" : "sync"}`));

  const spinner = startSpinner(dryRun ? "Preparing a sync preview" : "Preparing your website");
  let result: Awaited<ReturnType<typeof runSync>>;
  try {
    result = await runSync(config, {
      dryRun,
      log: spinner.info,
      onProgress: spinner.update,
      onFile: process.stdout.isTTY
        ? (kind, file, index, total) => spinner.update(`Processing ${kind} ${index} of ${total}: ${file}`)
        : undefined,
      onExternalOutput: (active) => {
        if (active) spinner.pause();
        else spinner.resume();
      },
    });
  } catch (error) {
    spinner.stop(cross("Synchronization did not finish"));
    try {
      recordSyncFailure(config.stateDir, error);
    } catch (historyError) {
      const original = error instanceof Error ? error.message : String(error);
      const historyMessage = historyError instanceof Error ? historyError.message : String(historyError);
      throw new Error(`${original}\nThe failed attempt could not be saved to history: ${historyMessage}`);
    }
    throw error;
  }
  spinner.stop();
  const { summary, built } = result;
  if (!dryRun) {
    try {
      recordSyncHistory(config.stateDir, summary, built);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`The website sync completed, but its history could not be saved: ${reason}`);
    }
  }
  printSummary(summary, config.rootDir, config.outputDir, built, true);
}
