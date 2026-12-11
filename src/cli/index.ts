import { c } from "./ui";
import { commandInit } from "./commands/init";
import { commandSync } from "./commands/sync";
import { commandWatch } from "./commands/watch";
import { commandWipe } from "./commands/wipe";

const HELP = `
${c.bold("my-quartz")} — turn an Obsidian vault into a static website

${c.bold("Usage:")}
  npx my-quartz init        Connect a vault and create config/my-quartz.ts
  npx my-quartz sync        Convert the vault and (re)build the website
  npx my-quartz watch       Re-sync automatically as the vault changes
  npx my-quartz wipe        Remove the project config and generated site data

${c.bold("Options:")}
  init    --vault <path>  Path to the Obsidian vault
          --title <name>  Site title
          --output <dir>  Where to write the website (default: ./dist)
  sync    --dry-run       Show what would change without writing anything
  watch   (uses sync.debounce from the config, default 2000ms)
  wipe    --yes           Skip the confirmation prompt

Examples:
  npx my-quartz init --vault ~/Obsidian --title "My Notes"
  npx my-quartz sync
  npx my-quartz sync --dry-run
  npx my-quartz watch
  npx my-quartz wipe
`;

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0];

  try {
    if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") {
      process.stdout.write(HELP);
      return;
    }
    switch (cmd) {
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
      default:
        process.stderr.write(c.red(`Unknown command: ${cmd}\n`));
        process.stderr.write(HELP);
        process.exitCode = 1;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(c.red(`✗ ${message}\n`));
    process.exitCode = 1;
  }
}

void main();
