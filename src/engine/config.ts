import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { MyQuartzConfig, ResolvedConfig } from "./types";

export const DEFAULT_EXCLUDES: string[] = [
  ".obsidian/**",
  ".trash/**",
  ".git/**",
  "node_modules/**",
  "**/.DS_Store",
  "**/Thumbs.db",
];

export const ASSET_EXTENSIONS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp", "ico",
  "mp3", "wav", "ogg", "m4a", "flac",
  "mp4", "webm", "mov",
  "pdf",
  "txt", "csv",
]);

export function isAssetPath(p: string): boolean {
  const ext = path.extname(p).toLowerCase().replace(/^\.?/, "");
  return ASSET_EXTENSIONS.has(ext.toLowerCase());
}

export function isNotePath(p: string): boolean {
  const ext = path.extname(p).toLowerCase();
  return ext === ".md" || ext === ".markdown";
}

export function isCanvasPath(p: string): boolean {
  return path.extname(p).toLowerCase() === ".canvas";
}

/** Walk up from `start` until a directory containing package.json is found. */
export function findProjectRoot(start: string): string {
  let dir = path.resolve(start);
  for (;;) {
    if (existsSync(path.join(dir, "package.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(
        `Could not find the Ob-host project (no package.json found in or above ${start}).`
      );
    }
    dir = parent;
  }
}

export class ConfigError extends Error {}

export async function loadRawConfig(configPath: string): Promise<MyQuartzConfig> {
  let raw: unknown;
  if (configPath.endsWith(".json")) {
    raw = JSON.parse(readFileSync(configPath, "utf8"));
  } else {
    // We run under tsx, so importing a TypeScript config works directly.
    const mod = await import(pathToFileURL(configPath).href);
    raw = mod.default ?? mod;
  }
  if (typeof raw !== "object" || raw === null) {
    throw new ConfigError("Config file must export an object.");
  }
  return raw as MyQuartzConfig;
}

/** Locate and load the project configuration. */
export async function loadConfig(cwd: string = process.cwd()): Promise<ResolvedConfig> {
  const rootDir = findProjectRoot(cwd);
  const candidates = [
    path.join(rootDir, "config", "my-quartz.ts"),
    path.join(rootDir, "config", "my-quartz.json"),
  ];
  const configPath = candidates.find((p) => existsSync(p));
  if (!configPath) {
    throw new ConfigError(
      `No configuration found. Expected one of:\n  ${candidates.join("\n  ")}\n\nRun \`npx ob-host init\` first to create one.`
    );
  }

  const raw = await loadRawConfig(configPath);

  if (!raw.vault || typeof raw.vault !== "string") {
    throw new ConfigError('Config must include a "vault" path (e.g. vault: "~/Obsidian").');
  }
  if (!raw.site || typeof raw.site.title !== "string" || raw.site.title.length === 0) {
    throw new ConfigError('Config must include site.title, e.g. site: { title: "My Site" }.');
  }

  const vaultDir = path.resolve(rootDir, expandHome(raw.vault));
  if (!existsSync(vaultDir) || !statSync(vaultDir).isDirectory()) {
    throw new ConfigError(`Vault directory does not exist: ${vaultDir}`);
  }
  const vaultRealDir = realSafe(vaultDir);

  const outputDir = path.resolve(rootDir, expandHome(raw.output ?? "./dist"));
  if (outputDir === path.join(rootDir, "public")) {
    throw new ConfigError(
      `The output directory cannot be the Next.js public directory (${outputDir}). Use "./dist" instead.`
    );
  }

  // Safety: the output must never overlap with the vault (we delete stale
  // generated files from the output directory).
  const outAbs = path.resolve(outputDir);
  const relToVault = path.relative(vaultDir, outAbs);
  if (relToVault === "" || !relToVault.startsWith("..")) {
    throw new ConfigError(
      `Refusing to write output (${outAbs}) inside the vault (${vaultDir}).`
    );
  }
  const vaultRelToOut = path.relative(outAbs, vaultDir);
  if (vaultRelToOut === "" || !vaultRelToOut.startsWith("..")) {
    throw new ConfigError(
      `Refusing to use output directory (${outAbs}) that contains the vault (${vaultDir}).`
    );
  }

  const stateDir = path.join(rootDir, ".my-quartz");
  const exclude = [
    ...DEFAULT_EXCLUDES,
    ...(Array.isArray(raw.exclude) ? raw.exclude : []),
  ];

  return {
    rootDir,
    vaultDir,
    vaultRealDir,
    outputDir: outAbs,
    stateDir,
    cacheDir: path.join(stateDir, "cache"),
    configPath,
    site: {
      title: raw.site.title,
      description: raw.site.description,
      url: raw.site.url,
    },
    sync: {
      mode: raw.sync?.mode,
      debounce: raw.sync?.debounce ?? 2000,
    },
    exclude,
    features: {
      search: raw.features?.search ?? true,
      graph: raw.features?.graph ?? true,
      backlinks: raw.features?.backlinks ?? true,
      tags: raw.features?.tags ?? true,
      darkMode: raw.features?.darkMode ?? true,
    },
  };
}

/** Expand a leading ~ to the user's home directory. */
export function expandHome(p: string): string {
  p = normalizePathInput(p);
  if (p === "~") return os.homedir();
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  return p;
}

/** Remove shell-escaped spaces pasted into an interactive path prompt. */
export function normalizePathInput(p: string): string {
  return p.replace(/\\ /g, " ");
}

/**
 * Resolve symlinks for a directory. If resolution fails (dangling symlink),
 * fall back to the original path so scanning can report a clean error.
 */
function realSafe(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
}
