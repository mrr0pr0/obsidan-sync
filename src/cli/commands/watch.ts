import chokidar from "chokidar";
import { c, check, cross, dot, parseFlags } from "../ui";
import { loadConfig, isNotePath, isAssetPath } from "../../engine/config";
import { runSync } from "../../sync/sync";
import { printSummary } from "./report";
import { recordSyncFailure, recordSyncHistory } from "../history";

export async function commandWatch(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  void flags;
  const config = await loadConfig();
  const debounce = config.sync.debounce ?? 2000;

  console.log("");
  console.log(c.bold("  Ob-host watch"));
  console.log(`  ${dot(`vault: ${config.vaultDir}`)}`);
  console.log(`  ${dot(`debounce: ${debounce}ms`)} `);
  console.log("  " + check("watching for changes"));

  let timer: NodeJS.Timeout | null = null;
  let running = false;
  let queued = false;

  const syncNow = async (): Promise<void> => {
    if (running) {
      queued = true;
      return;
    }
    running = true;
    const stamp = c.dim(`  [${new Date().toISOString().slice(11, 19)}] `);
    let syncCompleted = false;
    try {
      console.log(stamp + "syncing…");
      const { summary, built } = await runSync(config, {
        onProgress: (message) => console.log(`  ${dot(message)}`),
      });
      syncCompleted = true;
      recordSyncHistory(config.stateDir, summary, built);
      printSummary(summary, config.rootDir, config.outputDir, built);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (syncCompleted) {
        console.error(cross(`Sync completed, but its history could not be saved: ${message}`));
      } else {
        console.error(cross(message));
        try {
          recordSyncFailure(config.stateDir, err);
        } catch (historyError) {
          const historyMessage = historyError instanceof Error ? historyError.message : String(historyError);
          console.error(cross(`The failed attempt could not be saved to history: ${historyMessage}`));
        }
      }
      console.error(c.dim("Check that the vault is available and the website folder is writable."));
    } finally {
      running = false;
      if (queued) {
        queued = false;
        schedule();
      }
    }
  };

  const schedule = (): void => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void syncNow();
    }, debounce);
  };

  const isRelevant = (p: string): boolean => isNotePath(p) || isAssetPath(p);

  const watcher = chokidar.watch(config.vaultDir, {
    ignoreInitial: true,
    followSymlinks: false,
    // Never react to the project's own output/state or hidden directories.
    ignored: [...config.exclude, "**/.*"],
  });

  watcher
    .on("add", (p) => {
      if (isRelevant(p)) schedule();
    })
    .on("change", (p) => {
      if (isRelevant(p)) schedule();
    })
    .on("unlink", (p) => {
      if (isRelevant(p)) schedule();
    })
    .on("error", (err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.error(cross(`watch error: ${message}`));
    });

  const stop = (): void => {
    void watcher.close();
    console.log("");
    console.log(c.dim("  stopped watching."));
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  // Initial build, then stay awake for filesystem events.
  await new Promise<void>((resolve) => {
    watcher.once("ready", resolve);
  });
  await syncNow();

  // Keep the process alive indefinitely.
  await new Promise<void>(() => {});
}
