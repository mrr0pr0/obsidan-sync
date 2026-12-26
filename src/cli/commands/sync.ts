import { c, parseFlags } from "../ui";
import { loadConfig } from "../../engine/config";
import { runSync } from "../../sync/sync";
import { printSummary } from "./report";

export async function commandSync(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const dryRun = flags["dry-run"] === true;

  const config = await loadConfig();
  console.log(c.bold(`  Ob-host ${dryRun ? "sync --dry-run" : "sync"}`));

  const { summary, built } = await runSync(config, { dryRun });
  printSummary(summary, config.rootDir, config.outputDir, built, true);
}
