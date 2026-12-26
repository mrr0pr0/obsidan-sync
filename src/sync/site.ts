import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import type { ContentData, ResolvedConfig } from "../engine/types";
import { ASSET_BASE } from "../engine/content";
import { buildRss } from "../engine/feed";
import { buildSitemap } from "../engine/sitemap";

/**
 * Files/directories in the output that the engine manages itself and that
 * `syncDir` must never delete or overwrite from the Next.js build.
 */
/**
 * Top-level entries in the output that the engine manages itself and that
 * `syncDir` must never delete or overwrite from the Next.js build.
 * (Attachments are protected separately, per file — see syncDir.)
 */
const PROTECTED = new Set([
  "pagefind.js",
  "pagefind",
  "pagefind-ui.js",
  "pagefind-ui.css",
  "rss.xml",
  "sitemap.xml",
]);

function isWindows(): boolean {
  return process.platform === "win32";
}

/** Run `next build` (static export) and stream its output. */
export async function runNextBuild(rootDir: string): Promise<void> {
  const bin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
  const args = [bin, "build"];
  if (!existsSync(bin)) {
    throw new Error(
      "Could not find the Next.js binary in node_modules. Run `bun install` (or `npm install`) first."
    );
  }
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: rootDir,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    });
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => process.stdout.write(d));
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString();
      process.stderr.write(d);
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`next build failed (exit ${code}).\n${stderr.slice(-4000)}`));
    });
  });
}

/** Recursively list files under dir as relative POSIX paths. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const abs = path.join(d, e.name);
      const relNorm = path.relative(dir, abs).split(path.sep).join("/");
      if (e.isDirectory()) walk(abs);
      else out.push(relNorm);
    }
  };
  walk(dir);
  return out;
}

/**
 * Copy the Next.js export into the output directory and remove stale pages.
 */
export function syncDir(
  src: string,
  dest: string
): { copied: number; removed: number } {
  let copied = 0;
  let removed = 0;
  mkdirSync(dest, { recursive: true });

  const srcFiles = listFiles(src);
  for (const rel of srcFiles) {
    const toTop = rel.split("/")[0];
    if (PROTECTED.has(toTop)) {
      // Engine-managed file: always let the existing engine version win.
      continue;
    }
    const to = path.join(dest, ...rel.split("/"));
    if (existsSync(to)) {
      const a = statSync(path.join(src, ...rel.split("/")));
      const b = statSync(to);
      if (a.size === b.size && a.mtimeMs === b.mtimeMs) continue;
    }
    mkdirSync(path.dirname(to), { recursive: true });
    cpSync(path.join(src, ...rel.split("/")), to);
    copied++;
  }

  // Remove pages that no longer exist in the build (deleted notes etc.).
  const destFiles = listFiles(dest);
  for (const rel of destFiles) {
    const top = rel.split("/")[0];
    if (PROTECTED.has(top)) continue;
    if (!srcFiles.includes(rel)) {
      rmSync(path.join(dest, ...rel.split("/")), { force: true });
      removed++;
    }
  }
  return { copied, removed };
}

/**
 * Stage one attachment in Next's public directory for dev and static export.
 */
export function copyAsset(config: ResolvedConfig, vaultRelPath: string): void {
  const from = path.join(config.vaultDir, ...vaultRelPath.split("/"));
  const assetDir = path.join(config.rootDir, "public", ASSET_BASE.slice(1));
  const to = path.join(assetDir, ...vaultRelPath.split("/"));
  if (!existsSync(from)) return;
  const inside = to.startsWith(assetDir + path.sep);
  if (!inside) return; // never write outside the managed public directory
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to);
}

/** Delete one staged attachment (only ever inside the managed public directory). */
export function removeAsset(config: ResolvedConfig, vaultRelPath: string): void {
  const assetDir = path.join(config.rootDir, "public", ASSET_BASE.slice(1));
  const to = path.join(assetDir, ...vaultRelPath.split("/"));
  const inside = to.startsWith(assetDir + path.sep);
  if (!inside) return; // never delete outside the managed public directory
  rmSync(to, { force: true });
}

/** Write RSS + sitemap into the output directory. */
export function writeFeeds(data: ContentData, config: ResolvedConfig): void {
  writeFileSync(path.join(config.outputDir, "rss.xml"), buildRss(data, config));
  writeFileSync(path.join(config.outputDir, "sitemap.xml"), buildSitemap(data, config));
}

/** Stage Pagefind's generated bundle where Next dev serves public assets. */
export function ensurePagefindUi(rootDir: string, outputDir: string): void {
  const source = path.join(outputDir, "pagefind");
  const target = path.join(rootDir, "public", "pagefind");
  const publicDir = path.join(rootDir, "public");
  const relativeSource = path.relative(target, source);
  const relativeTarget = path.relative(source, target);
  const overlaps = (relative: string) =>
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative));

  if (overlaps(relativeSource) || overlaps(relativeTarget)) {
    throw new Error("The site output directory cannot overlap public/pagefind.");
  }
  if (!existsSync(path.join(source, "pagefind-ui.js"))) {
    throw new Error(`Pagefind UI bundle was not generated in ${source}.`);
  }
  if (lstatSync(publicDir, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error(`Refusing to stage Pagefind assets through a symbolic link: ${publicDir}.`);
  }
  const targetStats = lstatSync(target, { throwIfNoEntry: false });
  if (targetStats) {
    if (!targetStats.isDirectory()) {
      throw new Error(`Refusing to replace non-directory Pagefind assets at ${target}.`);
    }
    rmSync(target, { recursive: true, force: true });
  }

  mkdirSync(path.dirname(target), { recursive: true });
  cpSync(source, target, { recursive: true });
}

/** Run Pagefind over the generated site (writes pagefind.js + pagefind/). */
export async function runPagefind(rootDir: string, siteDir: string): Promise<void> {
  const bin = path.join(rootDir, "node_modules", ".bin", isWindows() ? "pagefind.cmd" : "pagefind");
  const command = existsSync(bin) ? bin : "pagefind";
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, ["--site", siteDir], {
      cwd: rootDir,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stdout.on("data", (d: Buffer) => process.stdout.write(d));
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString();
      process.stderr.write(d);
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`pagefind failed (exit ${code}).\n${stderr.slice(-2000)}`));
    });
  });
}

/** Clear a generated output directory before rebuilding it. */
export function cleanOutputDir(outputDir: string): void {
  if (!existsSync(outputDir)) return;
  for (const entry of readdirSync(outputDir)) {
    rmSync(path.join(outputDir, entry), { recursive: true, force: true });
  }
}
