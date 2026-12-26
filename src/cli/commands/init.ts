import path from "node:path";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { c, check, parseFlags, expandHome, ask } from "../ui";

function renderConfig(vault: string, output: string, title: string, description: string): string {
  return `/**
 * Ob-host configuration.
 * Edit this file, then re-run \`npx ob-host sync\` (or keep \`npx ob-host watch\` running).
 */
const config = {
  /** Path to the Obsidian vault. */
  vault: ${JSON.stringify(vault)},
  /** Where the generated website is written. */
  output: ${JSON.stringify(output)},
  site: {
    title: ${JSON.stringify(title)},
    description: ${JSON.stringify(description)},
    /** Public URL of the hosted site (used in RSS + sitemap). */
    // url: "https://notes.example.com",
  },
  sync: {
    /** Debounce for watch mode, in milliseconds. */
    debounce: 2000,
  },
  /** Extra glob patterns (relative to the vault) to exclude.
   *  .obsidian, .trash, .git and friends are always excluded. */
  exclude: [],
  features: {
    search: true,
    graph: true,
    backlinks: true,
    tags: true,
    darkMode: true,
  },
};

export default config;
`;
}

export async function commandInit(args: string[]): Promise<void> {
  const flags = parseFlags(args);

  console.log("");
  console.log(c.bold("Welcome to Ob-host!"));
  console.log("Let's connect your vault and set up your website.");
  console.log(c.dim("Your vault stays in its current location."));
  console.log("");

  let vault = flags.vault ? String(flags.vault) : "";
  if (!vault) {
    vault = await ask("Where is your Obsidian vault folder?", "~/Obsidian");
  }
  let title = flags.title ? String(flags.title) : "";
  if (!title) {
    title = await ask("What would you like to call your website?", "My Notes");
  }
  const output = flags.output ? String(flags.output) : "./dist";

  let vaultDir = path.resolve(process.cwd(), expandHome(vault));
  if (!existsSync(vaultDir)) {
    const unescapedVault = vault.replace(/\\ /g, " ");
    const unescapedVaultDir = path.resolve(process.cwd(), expandHome(unescapedVault));
    if (unescapedVault !== vault && existsSync(unescapedVaultDir)) {
      vault = unescapedVault;
      vaultDir = unescapedVaultDir;
    }
  }
  if (!existsSync(vaultDir)) {
    console.error(c.red(`Vault directory does not exist: ${vaultDir}`));
    process.exitCode = 1;
    return;
  }

  const rootDir = process.cwd();
  const outputDir = path.resolve(rootDir, expandHome(output));
  if (outputDir === vaultDir || outputDir.startsWith(vaultDir + path.sep) || vaultDir.startsWith(outputDir + path.sep)) {
    console.error(c.red(`Output directory must not overlap the vault: ${outputDir}`));
    process.exitCode = 1;
    return;
  }

  const configDir = path.join(rootDir, "config");
  const configPath = path.join(configDir, "my-quartz.ts");
  const description =
    flags.description ? String(flags.description) : `${title} — a notes website`;

  if (existsSync(configPath) && flags.yes !== true) {
    console.log(c.yellow(`An existing config at ${path.relative(rootDir, configPath)} will be replaced.`));
    const answer = await ask("Replace it? (y/N)", "N");
    if (!["y", "yes"].includes(answer.toLowerCase())) {
      console.log(c.dim("Setup cancelled. Your existing config was left unchanged."));
      return;
    }
  }

  mkdirSync(configDir, { recursive: true });
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(configPath, renderConfig(vault, output, title, description));

  console.log("");
  console.log(c.green(c.bold("Setup complete!")));
  console.log(check(`Vault connected: ${vaultDir}`));
  console.log(check(`Config created: ${path.relative(rootDir, configPath)}`));
  console.log(check(`Site output folder: ${outputDir}`));
  console.log("");
  console.log(c.bold("Next step"));
  console.log(`  Build your site: ${c.cyan("npx ob-host sync")}`);
  console.log(`  Keep it updated: ${c.cyan("npx ob-host watch")}`);
  console.log("");
}
