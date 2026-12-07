import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import type { ContentData, ResolvedConfig } from "../engine/types";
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
 *
 * `protectedFiles` lists engine-managed output files (currently referenced
 * attachments, as vault-relative paths) that must never be copied over or
 * deleted by this pass.
 */
export function syncDir(
  src: string,
  dest: string,
  protectedFiles: ReadonlySet<string> = new Set()
): { copied: number; removed: number } {
  let copied = 0;
  let removed = 0;
  mkdirSync(dest, { recursive: true });

  const srcFiles = listFiles(src);
  for (const rel of srcFiles) {
    const toTop = rel.split("/")[0];
    if (PROTECTED.has(toTop) || protectedFiles.has(rel)) {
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
    if (PROTECTED.has(top) || protectedFiles.has(rel)) continue;
    if (!srcFiles.includes(rel)) {
      rmSync(path.join(dest, ...rel.split("/")), { force: true });
      removed++;
    }
  }
  return { copied, removed };
}

/**
 * Copy one attachment into the output, mirroring its vault-relative path
 * (so vault `assets/pic.png` is published at `<output>/assets/pic.png`).
 */
export function copyAsset(config: ResolvedConfig, vaultRelPath: string): void {
  const from = path.join(config.vaultDir, ...vaultRelPath.split("/"));
  const to = path.join(config.outputDir, ...vaultRelPath.split("/"));
  if (!existsSync(from)) return;
  const inside = to.startsWith(config.outputDir + path.sep);
  if (!inside) return; // never write outside the output directory
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(from, to);
}

/** Delete one attachment from the output (only ever inside the output dir). */
export function removeAsset(config: ResolvedConfig, vaultRelPath: string): void {
  const to = path.join(config.outputDir, ...vaultRelPath.split("/"));
  const inside = to.startsWith(config.outputDir + path.sep);
  if (!inside) return; // never delete outside the output directory
  rmSync(to, { force: true });
}

/** Write RSS + sitemap into the output directory. */
export function writeFeeds(data: ContentData, config: ResolvedConfig): void {
  writeFileSync(path.join(config.outputDir, "rss.xml"), buildRss(data, config));
  writeFileSync(path.join(config.outputDir, "sitemap.xml"), buildSitemap(data, config));
}

/**
 * Ensure the Pagefind UI assets are available in the site.
 * Pagefind >= 1.5 writes pagefind-component-ui.{js,css} into the `pagefind/`
 * directory itself; the layout references them from there.
 */
export function ensurePagefindUi(outputDir: string): void {
  void outputDir; // assets live inside <output>/pagefind/ written by runPagefind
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

/** Remove the whole output directory contents (used on the first build). */
export function cleanOutputDir(outputDir: string): void {
  if (!existsSync(outputDir)) return;
  for (const entry of readdirSync(outputDir)) {
    rmSync(path.join(outputDir, entry), { recursive: true, force: true });
  }
}
