import packageInfo from "../../package.json";
import { findProjectRoot, loadConfig } from "../engine/config";
import { formatDuration } from "../engine/utils";
import { loadMostRecentSync, loadSyncHistory } from "./history";
import { commandInit } from "./commands/init";
import { commandSync } from "./commands/sync";
import { commandWatch } from "./commands/watch";
import { commandWipe } from "./commands/wipe";
import { c, check, cross, dot, pauseForEnter, selectMenu, confirm } from "./ui";

const HELP = `
${c.bold("Ob-host")} — turn an Obsidian vault into a website

${c.bold("Usage:")}
  npx ob-host             Open the interactive menu
  npx ob-host init        Connect a vault and configure your website
  npx ob-host sync        Convert the vault and update the website
  npx ob-host watch       Keep the website updated as notes change
  npx ob-host wipe        Remove generated website data and configuration
  npx ob-host status      View your vault and latest sync
  npx ob-host history     View recent completed syncs
  npx ob-host help        Show this help

${c.bold("Options:")}
  init    --vault <path>  Path to the Obsidian vault
          --title <name>  Website name
          --output <dir>  Website folder (default: ./dist)
          --description   Short website description
          --yes           Replace an existing config without asking
  sync    --dry-run       Preview changes without writing anything
  wipe    --yes           Skip the confirmation prompt

Your vault stays in its original location and is never changed by sync.
`;

const MENU_OPTIONS = [
  { value: "sync", label: "Start synchronization", description: "Update the website using the latest notes in your vault." },
  { value: "configure", label: "Configure synchronization", description: "Choose your vault, website details, and features." },
  { value: "vaults", label: "Manage vaults", description: "View or change the vault connected to this project." },
  { value: "status", label: "View synchronization status", description: "See your connected vault and the latest completed sync." },
  { value: "history", label: "View synchronization history", description: "Review recent successes and errors." },
  { value: "settings", label: "Settings", description: "Configure this project or remove generated website files." },
  { value: "help", label: "Help and documentation", description: "Learn what sync changes and how to get started." },
  { value: "exit", label: "Exit", description: "Close Ob-host." },
];

async function dashboardDescription(rootDir: string): Promise<string> {
  let configuration = "Setup: not configured";
  let vault = "Vault: not connected";
  let latestSync = "Last synchronization: none yet";
  try {
    const config = await loadConfig(rootDir);
    vault = `Vault: ${config.vaultDir}`;
    try {
      const last = loadMostRecentSync(config.stateDir);
      if (last) {
        configuration = `Sync status: ${last.success ? "ready" : "needs attention"} · Website: ${config.site.title}`;
        latestSync = `Last synchronization: ${last.success ? "" : "failed · "}${new Date(last.at).toLocaleString()}`;
        if (!last.success && last.error) latestSync += ` · ${last.error}`;
        if (last.fromExistingBuild) latestSync += " (last successful site build)";
      } else {
        configuration = `Sync status: ready · Website: ${config.site.title}`;
      }
    } catch (error) {
      configuration = `Sync status: unable to read history · Website: ${config.site.title}`;
      latestSync = `Last synchronization: history unavailable (${errorMessage(error)})`;
    }
  } catch (error) {
    const reason = errorMessage(error).split(/\r?\n/)[0];
    configuration = /No configuration found/.test(reason)
      ? "Setup: not configured · Choose Configure synchronization to begin"
      : `Setup: needs attention (${reason})`;
  }
  return [
    "Turn your Obsidian vault into a searchable, shareable website. Your vault is never modified.",
    configuration,
    vault,
    latestSync,
  ].join("\n");
}

async function showStatus(): Promise<void> {
  console.log("");
  console.log(c.bold("Synchronization status"));
  try {
    const config = await loadConfig();
    console.log(check("Configuration is ready"));
    console.log(`  ${dot(`Website: ${config.site.title}`)}`);
    console.log(`  ${dot(`Vault: ${config.vaultDir}`)}`);
    console.log(`  ${dot(`Website folder: ${config.outputDir}`)}`);
    const history = loadSyncHistory(config.stateDir);
    const latest = history.at(-1);
    if (latest?.success) {
      console.log(`  ${dot(`Last completed: ${new Date(latest.at).toLocaleString()}`)}`);
      console.log(`  ${dot(`${latest.notes} notes, ${latest.canvases} canvas files · ${formatDuration(latest.durationMs)}`)}`);
    } else if (latest) {
      console.log(`  ${cross(`Last attempt failed: ${new Date(latest.at).toLocaleString()}`)}`);
      if (latest.error) console.log(`  ${dot(latest.error)}`);
    } else {
      const previousBuild = loadMostRecentSync(config.stateDir);
      if (previousBuild) {
        console.log(`  ${dot(`Last successful site build: ${new Date(previousBuild.at).toLocaleString()}`)}`);
      } else {
        console.log(`  ${c.yellow("No completed sync has been recorded yet.")}`);
      }
    }
  } catch (error) {
    console.error(cross(errorMessage(error)));
    console.log("  Choose “Configure synchronization” to connect a vault or fix the settings.");
  }
  console.log("");
}

async function showHistory(): Promise<void> {
  console.log("");
  console.log(c.bold("Recent synchronization history"));
  try {
    const config = await loadConfig();
    const history = loadSyncHistory(config.stateDir);
    if (history.length === 0) {
      console.log(c.dim("No completed syncs yet. Start synchronization to create your first website."));
    } else {
      for (const entry of [...history].reverse().slice(0, 10)) {
        if (entry.success) {
          const result = entry.built ? "website updated" : "already up to date";
          console.log(`  ${c.dim(new Date(entry.at).toLocaleString())}  ${result}`);
          console.log(`    ${entry.notes} notes · ${entry.canvases} canvas files · ${formatDuration(entry.durationMs)}`);
          console.log(`    ${entry.added} added · ${entry.updated} updated · ${entry.removed} removed`);
        } else {
          console.log(`  ${c.dim(new Date(entry.at).toLocaleString())}  ${c.red("synchronization failed")}`);
          console.log(`    ${entry.error}`);
        }
      }
    }
  } catch (error) {
    console.error(cross(errorMessage(error)));
    console.log("  Check that your vault is configured and the project history file is readable.");
  }
  console.log("");
}

async function showHelp(): Promise<void> {
  console.log("");
  console.log(c.bold("How Ob-host works"));
  console.log("Ob-host reads Markdown notes and linked attachments from one Obsidian vault,");
  console.log("then creates a static website in the folder you choose.");
  console.log("");
  console.log("Your notes are not moved, edited, or deleted. Generated website files are");
  console.log("kept separate from the vault. Removed notes are removed only from that site.");
  console.log("");
  console.log("Start by configuring a vault, then choose Start synchronization. Use");
  console.log("“Help and documentation” in README.md for setup details and all command flags.");
  console.log("");
  console.log(c.bold("Commands"));
  console.log("  init    Configure the vault and website");
  console.log("  sync    Build or update the website");
  console.log("  watch   Keep syncing after note changes");
  console.log("  wipe    Remove generated files after confirmation");
  console.log("");
}

async function runMenu(): Promise<void> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    process.stdout.write(HELP);
    return;
  }
  const rootDir = findProjectRoot(process.cwd());

  for (;;) {
    const choice = await selectMenu(
      `Ob-host  v${packageInfo.version}`,
      MENU_OPTIONS,
      await dashboardDescription(rootDir)
    );
    if (!choice || choice === "exit") return;

    try {
      if (choice === "sync") {
        const config = await loadConfig(rootDir);
        const approved = await confirm(
          "Start synchronization?",
          `The generated website in ${config.outputDir} and its managed search and attachment files may be updated. Removed notes leave the site only; your vault and unrelated files are not changed.`
        );
        if (approved) await commandSync([]);
      } else if (choice === "configure") {
        await commandInit([]);
      } else if (choice === "vaults") {
        await manageVaults();
      } else if (choice === "status") {
        await showStatus();
      } else if (choice === "history") {
        await showHistory();
      } else if (choice === "settings") {
        await showSettings();
      } else if (choice === "help") {
        await showHelp();
      }
    } catch (error) {
      showError(error);
    }
    await pauseForEnter();
  }
}

async function manageVaults(): Promise<void> {
  let currentVault = "No vault connected";
  try {
    currentVault = (await loadConfig()).vaultDir;
  } catch (error) {
    currentVault = `Not connected (${errorMessage(error)})`;
  }
  const choice = await selectMenu(
    "Manage vaults",
    [
      { value: "change", label: "Connect or change vault", description: "This project uses one vault at a time." },
      { value: "back", label: "Back to main menu" },
    ],
    `Connected vault: ${currentVault}\nChanging the vault does not move or edit any files.`
  );
  if (choice === "change") await commandInit([]);
}

async function showSettings(): Promise<void> {
  const choice = await selectMenu(
    "Settings",
    [
      { value: "configure", label: "Website and sync settings", description: "Change the connected vault, website details, or features." },
      { value: "wipe", label: "Remove generated files", description: "Delete the generated site and project state after confirmation." },
      { value: "back", label: "Back to main menu" },
    ],
    "Generated website files can be rebuilt from your vault at any time."
  );
  if (choice === "configure") await commandInit([]);
  if (choice === "wipe") await commandWipe([]);
}

function showError(error: unknown): void {
  const message = errorMessage(error);
  console.error("");
  console.error(cross(`What went wrong: ${message}`));
  if (/does not exist|not a directory|ENOENT/i.test(message)) {
    console.error("This usually means a folder was moved or renamed. Check that the vault and website folders still exist, then update their locations.");
  } else if (/permission|EACCES|EPERM/i.test(message)) {
    console.error("Your account may not have access to a required folder. Check vault read access and website-folder write access.");
  } else if (/build|pagefind|Next\\.js/i.test(message)) {
    console.error("The website builder could not finish. Review its output above, check that dependencies are installed, and retry.");
  } else if (/Refusing to wipe|cannot be safely wiped/i.test(message)) {
    console.error("Cleanup stopped because a target may contain project or vault data. Review the path in the error; move generated output to a dedicated folder.");
  } else if (/canvas|invalid JSON|parse/i.test(message)) {
    console.error("A note or canvas may contain invalid content. Fix the file named in the error above, then try again.");
  } else if (/No configuration found|Config must|configuration file/i.test(message)) {
    console.error("The project settings may be missing or invalid. Choose Configure synchronization to create or review them.");
  } else {
    console.error("The operation may have stopped because a source file could not be read or a destination could not be updated. Check the detailed error, vault availability, and write access, then retry.");
  }
  console.error("");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0];

  try {
    if (!cmd) {
      await runMenu();
      return;
    }
    if (cmd === "help" || cmd === "--help" || cmd === "-h") {
      process.stdout.write(HELP);
      return;
    }
    switch (cmd) {
      case "menu":
        await runMenu();
        break;
      case "init":
        await commandInit(args.slice(1));
        break;
      case "sync":
        await commandSync(args.slice(1));
        break;
      case "watch":
        await commandWatch(args.slice(1));
        break;
      case "wipe":
        await commandWipe(args.slice(1));
        break;
      case "status":
        await showStatus();
        break;
      case "history":
        await showHistory();
        break;
      default:
        process.stderr.write(c.red(`Unknown command: ${cmd}\n`));
        process.stderr.write(HELP);
        process.exitCode = 1;
    }
  } catch (error) {
    showError(error);
    process.exitCode = 1;
  }
}

void main();
