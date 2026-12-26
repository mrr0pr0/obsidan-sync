import { c, cross, parseFlags, startSpinner } from "../ui";
import { loadConfig } from "../../engine/config";
import { runSync } from "../../sync/sync";
import { printSummary } from "./report";

export async function commandSync(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const dryRun = flags["dry-run"] === true;

  const config = await loadConfig();
  console.log(c.bold(`  Ob-host ${dryRun ? "sync --dry-run" : "sync"}`));

  const spinner = startSpinner(dryRun ? "Preparing a sync preview" : "Starting sync");
  let result: Awaited<ReturnType<typeof runSync>>;
  try {
    result = await runSync(config, {
      dryRun,
      log: spinner.info,
      onProgress: spinner.update,
      onExternalOutput: (active) => {
        if (active) spinner.pause();
        else spinner.resume();
      },
    });
  } catch (error) {
    spinner.stop(cross("Sync failed"));
    throw error;
  }
  spinner.stop();
  const { summary, built } = result;
  printSummary(summary, config.rootDir, config.outputDir, built, true);
}
