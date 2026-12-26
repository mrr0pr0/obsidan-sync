import path from "node:path";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { c, check, parseFlags, expandHome, ask } from "../ui";

function renderConfig(vault: string, output: string, title: string, description: string): string {
  return `/**
 * Ob-host configuration.
 * Edit this file, then re-run \`bun run ob-host:sync\` (or keep \`bun run ob-host:watch\` running).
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

  let vault = flags.vault ? String(flags.vault) : "";
  if (!vault) {
    vault = await ask("Path to your Obsidian vault", "~/Obsidian");
  }
  let title = flags.title ? String(flags.title) : "";
  if (!title) {
    title = await ask("Site title", "My Notes");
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
  const configDir = path.join(rootDir, "config");
  mkdirSync(configDir, { recursive: true });
  const configPath = path.join(configDir, "my-quartz.ts");

  const description =
    flags.description ? String(flags.description) : `${title} — a notes website`;
  writeFileSync(configPath, renderConfig(vault, output, title, description));

  // Make sure the output directory exists.
  const outputDir = path.resolve(rootDir, expandHome(output));
  if (outputDir === vaultDir || outputDir.startsWith(vaultDir + path.sep) || vaultDir.startsWith(outputDir + path.sep)) {
    console.error(c.red(`Output directory must not overlap the vault: ${outputDir}`));
    process.exitCode = 1;
    return;
  }
  mkdirSync(outputDir, { recursive: true });

  console.log("");
  console.log(check(`connected to vault: ${vaultDir}`));
  console.log(check(`config written to ${path.relative(rootDir, configPath)}`));
  console.log(check(`output directory: ${outputDir}`));
  console.log("");
  console.log(`  ${c.bold("Next:")} ${c.cyan("bun run ob-host:sync")}  ${c.dim("(build the website now)")}`);
  console.log(`  ${c.dim("or")}    ${c.cyan("bun run ob-host:watch")} ${c.dim("(keep it in sync automatically)")}`);
  console.log("");
}
