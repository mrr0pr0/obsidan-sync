import { existsSync, lstatSync, realpathSync, rmSync } from "node:fs";
import path from "node:path";
import { findProjectRoot, loadRawConfig } from "../../engine/config";
import { c, check, expandHome, parseFlags, confirm } from "../ui";

const CONFIG_FILES = ["config/my-quartz.ts", "config/my-quartz.json"];
const FIXED_PATHS = [
  ".next",
  ".my-quartz",
  "out",
  "dist",
  "public/my-quartz-assets",
  "public/pagefind",
  "src/content/content.json",
];
const PROTECTED_OUTPUT_ROOTS = new Set([
  ".git",
  "app",
  "bin",
  "config",
  "node_modules",
  "public",
  "samples",
  "scripts",
  "src",
]);

function containsPath(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate);
  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function pathsOverlap(first: string, second: string): boolean {
  return containsPath(first, second) || containsPath(second, first);
}

function assertNoSymlinkTraversal(rootDir: string, target: string): void {
  let current = rootDir;
  for (const segment of path.relative(rootDir, target).split(path.sep)) {
    current = path.join(current, segment);
    if (!existsSync(current)) return;
    if (lstatSync(current).isSymbolicLink()) {
      throw new Error(`Refusing to wipe through a symbolic link: ${current}`);
    }
  }
}

function assertSafeOutput(rootDir: string, outputDir: string): void {
  const relative = path.relative(rootDir, outputDir);
  if (!relative || relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`Refusing to wipe output outside the project: ${outputDir}`);
  }
  const firstSegment = relative.split(path.sep)[0];
  if (PROTECTED_OUTPUT_ROOTS.has(firstSegment)) {
    throw new Error(`Refusing to wipe project source or assets at ${outputDir}`);
  }
  assertNoSymlinkTraversal(rootDir, outputDir);
}

export async function commandWipe(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  if (Object.keys(flags).some((key) => key !== "yes") || (flags.yes !== undefined && flags.yes !== true)) {
    throw new Error('Usage: npx ob-host wipe [--yes]');
  }

  const rootDir = findProjectRoot(process.cwd());
  const configPaths = CONFIG_FILES.map((file) => path.join(rootDir, file));
  const configPath = configPaths.find((file) => existsSync(file));

  let vaultDir: string | undefined;
  let outputDir = path.join(rootDir, "dist");
  if (configPath) {
    const config = await loadRawConfig(configPath);
    if (typeof config.vault !== "string" || !config.vault.trim()) {
      throw new Error(`Cannot safely wipe with an invalid vault path in ${path.relative(rootDir, configPath)}.`);
    }
    if (config.output !== undefined && typeof config.output !== "string") {
      throw new Error(`Cannot safely wipe with an invalid output path in ${path.relative(rootDir, configPath)}.`);
    }
    vaultDir = path.resolve(rootDir, expandHome(config.vault));
    outputDir = path.resolve(rootDir, expandHome(config.output ?? "./dist"));
  }
  assertSafeOutput(rootDir, outputDir);

  const targets = [
    ...FIXED_PATHS.map((relative) => path.join(rootDir, relative)),
    outputDir,
    ...configPaths,
  ].filter((target, index, all) => all.indexOf(target) === index);

  for (const target of targets) {
    assertNoSymlinkTraversal(rootDir, target);
  }

  if (vaultDir) {
    const vaultPaths = [vaultDir];
    if (existsSync(vaultDir)) vaultPaths.push(realpathSync(vaultDir));
    for (const target of targets) {
      if (vaultPaths.some((vault) => pathsOverlap(target, vault))) {
        throw new Error(`Refusing to wipe because ${target} overlaps the configured vault. The vault was not touched.`);
      }
    }
  }

  const devLock = path.join(rootDir, ".next", "dev", "lock");
  if (existsSync(devLock)) {
    throw new Error("Stop the running `bun dev` server with Ctrl+C, then run `npx ob-host wipe` again.");
  }

  console.log("");
  console.log(c.yellow(c.bold("You're about to remove Ob-host's generated files:")));
  for (const target of targets) {
    console.log(`  ${path.relative(rootDir, target) || "."}`);
  }
  console.log(c.dim("This permanently removes the listed project files. Your vault and unrelated public assets are not affected."));
  console.log("");

  if (flags.yes !== true) {
    const approved = await confirm(
      "Remove these generated files?",
      "This cannot be undone. Your Obsidian vault will remain untouched."
    );
    if (!approved) {
      console.log(c.dim("Cancelled. No files were removed."));
      return;
    }
  }

  console.log("");
  for (const target of targets) {
    if (!existsSync(target)) continue;
    rmSync(target, { recursive: true, force: true });
    console.log(check(`removed ${path.relative(rootDir, target) || "."}`));
  }

  console.log("");
  console.log(c.green(c.bold("Wipe complete.")));
  console.log("Your Obsidian vault was not changed.");
  console.log(`To set up again, run ${c.cyan("npx ob-host init")}.`);
  console.log("");
}
