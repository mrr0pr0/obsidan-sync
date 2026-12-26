import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type {
  RenderedNote,
  ResolvedConfig,
  SyncSummary,
  VaultFile,
} from "../engine/types";
import { convertNote, hashFile } from "../engine/convert";
import { assembleContent, ASSET_BASE } from "../engine/content";
import { slugOf } from "../engine/utils";
import { parseNoteMeta, type NoteMeta } from "../obsidian/meta";
import { parseCanvasFile } from "../obsidian/canvas";
import { scanVault } from "../obsidian/vault";
import {
  NoteIndex,
  AssetIndex,
  CanvasIndex,
  type NoteIndexEntry,
} from "../obsidian/resolve";
import { loadManifest, saveManifest, type Manifest } from "./manifest";
import {
  cleanOutputDir,
  copyAsset,
  ensurePagefindUi,
  removeAsset,
  runNextBuild,
  runPagefind,
  syncDir,
  writeFeeds,
} from "./site";

export interface SyncOptions {
  dryRun?: boolean;
  /** Log function. Defaults to console.log. */
  log?: (msg: string) => void;
  /** Called when the sync moves to a new stage. */
  onProgress?: (message: string) => void;
  /** Called with the current file and its position in that operation. */
  onFile?: (kind: "note" | "canvas" | "attachment", file: string, index: number, total: number) => void;
  /** Called while a child process writes directly to the terminal. */
  onExternalOutput?: (active: boolean) => void;
  /** Verbose logging of every converted note. */
  verbose?: boolean;
}

export interface SyncResult {
  summary: SyncSummary;
  /** true when the site was (re)built, false when nothing changed. */
  built: boolean;
}

/** Location of the generated content island the Next.js app reads. */
export function contentJsonPath(rootDir: string): string {
  return path.join(rootDir, "src", "content", "content.json");
}

export async function runSync(config: ResolvedConfig, opts: SyncOptions = {}): Promise<SyncResult> {
  const t0 = Date.now();
  const log = opts.log ?? ((m: string) => console.log(m));
  const onProgress = opts.onProgress ?? (() => {});
  const onFile = opts.onFile ?? (() => {});
  const onExternalOutput = opts.onExternalOutput ?? (() => {});
  const dryRun = opts.dryRun ?? false;

  // ------------------------------------------------------------------ scan
  onProgress("Scanning your vault");
  const { files, unsafeSkipped } = scanVault(config);
  const fileByRel = new Map<string, VaultFile>(files.map((f) => [f.relPath, f]));
  const noteFiles = files.filter((f) => f.isNote);
  const canvasFiles = files.filter((f) => f.isCanvas);
  const assetFiles = files.filter((f) => !f.isNote && !f.isCanvas);
  const prev = loadManifest(config.stateDir);

  // ------------------------------------------------------- classify notes
  const newNotes: VaultFile[] = [];
  const changedNotes: VaultFile[] = [];
  const removedNoteRels: string[] = [];
  for (const f of noteFiles) {
    const p = prev.notes[f.relPath];
    if (!p) {
      newNotes.push(f);
    } else if (p.size !== f.size || p.mtimeMs !== f.mtimeMs) {
      if (hashFile(f.absPath) !== p.hash) changedNotes.push(f);
      // mtime-only change: manifest gets refreshed, no re-render needed.
    }
  }
  for (const rel of Object.keys(prev.notes)) {
    if (!fileByRel.has(rel)) removedNoteRels.push(rel);
  }

  // --------------------------------------------- resolution index + signature
  const metas = noteFiles.map((f) => parseNoteMeta(f.absPath, f.relPath, f.mtimeMs));
  const metaBySlug = new Map<string, NoteMeta>(metas.map((m) => [m.slug, m]));
  const indexEntries: NoteIndexEntry[] = metas.map((m) => ({
    slug: m.slug,
    keys: [path.posix.basename(m.slug), m.slug, ...m.aliases],
  }));
  const noteIndex = new NoteIndex(indexEntries);
  const assetIndex = new AssetIndex(assetFiles);
  const canvasIndex = new CanvasIndex(canvasFiles);

  const signatureSource = [
    ASSET_BASE,
    ...indexEntries.flatMap((e) => e.keys),
    ...assetFiles.map((f) => f.relPath),
    ...canvasFiles.map((f) => f.relPath),
  ]
    .sort()
    .join("\n");
  const indexSignature = createHash("sha1").update(signatureSource).digest("hex");

  // ------------------------------------------------------- what to render
  const toRender = new Set<string>();
  if (indexSignature !== prev.indexSignature) {
    // The set of resolvable names changed: links/embeds may now resolve
    // differently everywhere, so every note is re-rendered once.
    for (const f of noteFiles) toRender.add(slugOf(f.relPath));
  } else {
    for (const f of newNotes) toRender.add(slugOf(f.relPath));
    for (const f of changedNotes) toRender.add(slugOf(f.relPath));
  }

  // ---------------------------------------------------------------- render
  onProgress(`Rendering ${noteFiles.length} notes`);
  const renderedBySlug = new Map<string, RenderedNote>();
  let cacheHits = 0;
  for (const [index, f] of noteFiles.entries()) {
    onFile("note", f.relPath, index + 1, noteFiles.length);
    const slug = slugOf(f.relPath);
    let note: RenderedNote | null = null;
    if (!toRender.has(slug)) {
      const cached = readNoteCache(config.cacheDir, prev.notes[f.relPath]?.hash, indexSignature);
      if (cached) {
        note = cached;
        cacheHits++;
      }
    }
    if (!note) {
      note = await convertNote(f, {
        noteIndex,
        assetIndex,
        canvasIndex,
        noteMeta: metaBySlug,
        noteDir: "",
        assetBase: ASSET_BASE,
        onAssetRef: () => {},
        onNoteLink: () => {},
        onTag: () => {},
      });
      if (!dryRun) writeNoteCache(config.cacheDir, indexSignature, note);
    }
    renderedBySlug.set(slug, note);
  }

  // ------------------------------------------------------------- assets
  onProgress("Reading canvas boards");
  const convertedCanvases = await Promise.all(
    canvasFiles.map((file, index) => {
      onFile("canvas", file.relPath, index + 1, canvasFiles.length);
      return parseCanvasFile(file, noteIndex, assetIndex, canvasIndex, metaBySlug);
    })
  );
  const canvases = convertedCanvases.map(({ canvas }) => canvas);
  const canvasByRel = new Map(
    canvasFiles.map((file, index) => [file.relPath, convertedCanvases[index]])
  );
  const newCanvases: string[] = [];
  const updatedCanvases: string[] = [];
  const removedCanvases: string[] = [];
  for (const file of canvasFiles) {
    const previous = prev.canvases[file.relPath];
    const current = canvasByRel.get(file.relPath);
    if (!previous) newCanvases.push(file.relPath);
    else if (previous.hash !== current?.hash) updatedCanvases.push(file.relPath);
  }
  for (const rel of Object.keys(prev.canvases)) {
    if (!canvasByRel.has(rel)) removedCanvases.push(rel);
  }

  const referenced = new Map<string, string[]>();
  for (const note of renderedBySlug.values()) {
    for (const a of note.assets) {
      const list = referenced.get(a) ?? [];
      list.push(note.slug);
      referenced.set(a, list);
    }
  }
  for (const canvas of canvases) {
    for (const asset of canvas.assets) {
      const list = referenced.get(asset) ?? [];
      list.push(`canvas:${canvas.slug}`);
      referenced.set(asset, list);
    }
  }

  const newAssets: string[] = [];
  const updatedAssets: string[] = [];
  const removedAssets: string[] = [];
  for (const rel of referenced.keys()) {
    const p = prev.assets[rel];
    const f = fileByRel.get(rel);
    if (!p) {
      newAssets.push(rel);
    } else if (f && (p.size !== f.size || p.mtimeMs !== f.mtimeMs) && hashFile(f.absPath) !== p.hash) {
      updatedAssets.push(rel);
    }
  }
  for (const rel of Object.keys(prev.assets)) {
    if (!referenced.has(rel)) removedAssets.push(rel);
  }

  // --------------------------------------------------------------- output
  onProgress("Preparing site content");
  const notes = [...renderedBySlug.values()];
  const data = assembleContent(notes, canvases, config);

  const summary: SyncSummary = {
    connected: true,
    newNotes: newNotes.map((f) => f.relPath),
    updatedNotes: changedNotes.map((f) => f.relPath),
    removedNotes: removedNoteRels,
    newCanvases,
    updatedCanvases,
    removedCanvases,
    updatedAssets: [...newAssets, ...updatedAssets].sort(),
    removedAssets: removedAssets.sort(),
    skippedUnsafe: [...unsafeSkipped].sort(),
    totalNotes: notes.length,
    totalCanvases: canvases.length,
    dryRun,
    durationMs: 0,
  };

  if (dryRun) {
    onProgress("Preview ready");
    summary.durationMs = Date.now() - t0;
    return { summary, built: false };
  }

  // ------------------------------------------------------- build decision
  const assetChangeCount = newAssets.length + updatedAssets.length + removedAssets.length;
  const canvasChanged =
    newCanvases.length > 0 ||
    updatedCanvases.length > 0 ||
    removedCanvases.length > 0;
  const contentChanged =
    newNotes.length > 0 ||
    changedNotes.length > 0 ||
    removedNoteRels.length > 0 ||
    assetChangeCount > 0 ||
    canvasChanged ||
    !existsSync(contentJsonPath(config.rootDir));
  const missingPublicAsset = [...referenced.keys()].some((rel) =>
    !existsSync(
      path.join(config.rootDir, "public", ASSET_BASE.slice(1), ...rel.split("/"))
    )
  );
  const siteChanged =
    contentChanged || missingPublicAsset || websiteSourceChanged(config.rootDir);

  if (!siteChanged) {
    onProgress("Your site is already up to date");
    // Nothing to do; keep the manifest fresh (mtime-only updates included).
    persistManifest(
      config,
      prev,
      noteFiles,
      canvasFiles,
      fileByRel,
      renderedBySlug,
      canvasByRel,
      referenced,
      indexSignature
    );
    summary.durationMs = Date.now() - t0;
    return { summary, built: false };
  }

  // Content island for the Next.js app.
  const contentPath = contentJsonPath(config.rootDir);
  mkdirSync(path.dirname(contentPath), { recursive: true });
  writeFileSync(contentPath, JSON.stringify(data));

  // Stage attachments for Next dev; the production build includes public
  // files in its export. Stale attachments are removed from the managed dir.
  let attachmentIndex = 0;
  for (const rel of referenced.keys()) {
    onFile("attachment", rel, ++attachmentIndex, referenced.size);
    copyAsset(config, rel);
  }
  for (const rel of removedAssets) removeAsset(config, rel);

  // Build the static site and copy its export to the configured output.
  const outDir = path.join(config.rootDir, "out");
  cleanOutputDir(outDir);
  onProgress("Building your website");
  onExternalOutput(true);
  try {
    await runNextBuild(config.rootDir);
  } finally {
    onExternalOutput(false);
  }
  const { copied, removed } = syncDir(outDir, config.outputDir);

  // Feeds + search index.
  writeFeeds(data, config);
  if (config.features.search) {
    onProgress("Building the search index");
    onExternalOutput(true);
    try {
      await runPagefind(config.rootDir, config.outputDir);
    } finally {
      onExternalOutput(false);
    }
    ensurePagefindUi(config.rootDir, config.outputDir);
  }

  // Record that the current website source has been built.
  writeBuildMarker(config.rootDir);

  // Prune render cache entries that no longer match any note.
  pruneNoteCache(config.cacheDir, new Set(notes.map((n) => n.hash)));

  // Persist state.
  persistManifest(
    config,
    prev,
    noteFiles,
    canvasFiles,
    fileByRel,
    renderedBySlug,
    canvasByRel,
    referenced,
    indexSignature
  );

  summary.durationMs = Date.now() - t0;
  log(`  (${copied} files written, ${removed} stale pages removed, ${cacheHits} cache hits)`);
  return { summary, built: true };
}

/**
 * The website source (app/, components, styles, config) is versioned with
 * the repo. Rebuild when it changed since the last successful build.
 */
function websiteSourceChanged(rootDir: string): boolean {
  const markerDir = path.join(rootDir, ".my-quartz");
  const marker = path.join(markerDir, "build-marker.json");
  if (!existsSync(marker)) return true;
  try {
    const markerData = JSON.parse(readFileSync(marker, "utf8")) as { sig: string };
    return markerData.sig !== websiteSignature(rootDir);
  } catch {
    return true;
  }
}

/** Coarse signature over the website source (size + mtime per file). */
function websiteSignature(rootDir: string): string {
  const h = createHash("sha1");
  for (const dir of ["app", "src"]) {
    const abs = path.join(rootDir, dir);
    if (!existsSync(abs)) continue;
    for (const rel of listTree(abs).sort()) {
      // The generated content island changes on every build; ignore it.
      if (dir === "src" && (rel.startsWith("content/") || rel === "content")) continue;
      const p = path.join(abs, rel);
      let st;
      try {
        st = statSync(p);
      } catch {
        continue;
      }
      if (!st.isFile()) continue;
      h.update(`${rel}:${st.size}:${Math.floor(st.mtimeMs)}\n`);
    }
  }
  return h.digest("hex");
}

function listTree(dir: string): string[] {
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
      const rel = path.relative(dir, abs).split(path.sep).join("/");
      if (e.isDirectory()) walk(abs);
      else out.push(rel);
    }
  };
  walk(dir);
  return out;
}

function writeBuildMarker(rootDir: string): void {
  const markerDir = path.join(rootDir, ".my-quartz");
  mkdirSync(markerDir, { recursive: true });
  writeFileSync(
    path.join(markerDir, "build-marker.json"),
    JSON.stringify({ sig: websiteSignature(rootDir), at: new Date().toISOString() })
  );
}

// ------------------------------------------------------------------ cache

interface CacheEntry {
  sig: string;
  note: RenderedNote;
}

function cachePathFor(cacheDir: string, key: string): string {
  return path.join(cacheDir, "notes", `${key}.json`);
}

function readNoteCache(cacheDir: string, key: string | undefined, sig: string): RenderedNote | null {
  if (!key) return null;
  const p = cachePathFor(cacheDir, key);
  if (!existsSync(p)) return null;
  try {
    const entry = JSON.parse(readFileSync(p, "utf8")) as CacheEntry;
    if (entry.sig !== sig) return null;
    return entry.note;
  } catch {
    return null;
  }
}

function writeNoteCache(cacheDir: string, sig: string, note: RenderedNote): void {
  const dir = path.join(cacheDir, "notes");
  mkdirSync(dir, { recursive: true });
  const entry: CacheEntry = { sig, note };
  writeFileSync(cachePathFor(cacheDir, note.hash), JSON.stringify(entry));
}

function pruneNoteCache(cacheDir: string, keepHashes: Set<string>): void {
  const dir = path.join(cacheDir, "notes");
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith(".json")) continue;
    const key = f.slice(0, -5);
    if (![...keepHashes].includes(key)) {
      rmSync(path.join(dir, f), { force: true });
    }
  }
}

// --------------------------------------------------------------- manifest

function persistManifest(
  config: ResolvedConfig,
  prev: Manifest,
  noteFiles: VaultFile[],
  canvasFiles: VaultFile[],
  assetFiles: Map<string, VaultFile>,
  renderedBySlug: Map<string, RenderedNote>,
  canvasesByRel: Map<string, Awaited<ReturnType<typeof parseCanvasFile>>>,
  referenced: Map<string, string[]>,
  indexSignature: string
): void {
  const next: Manifest = {
    version: 1,
    indexSignature,
    notes: {},
    assets: {},
    canvases: {},
  };

  for (const f of noteFiles) {
    const slug = slugOf(f.relPath);
    const rendered = renderedBySlug.get(slug);
    const prevEntry = prev.notes[f.relPath];
    if (!rendered && !prevEntry) continue;
    next.notes[f.relPath] = {
      size: f.size,
      mtimeMs: f.mtimeMs,
      hash: rendered?.hash ?? prevEntry?.hash ?? "",
      slug,
      assets: rendered ? rendered.assets : (prevEntry?.assets ?? []),
    };
  }

  for (const file of canvasFiles) {
    const parsed = canvasesByRel.get(file.relPath);
    if (!parsed) continue;
    next.canvases[file.relPath] = {
      size: file.size,
      mtimeMs: file.mtimeMs,
      hash: parsed.hash,
      slug: parsed.canvas.slug,
      assets: parsed.canvas.assets,
    };
  }

  for (const [rel, refs] of referenced) {
    const prevEntry = prev.assets[rel];
    const f = assetFiles.get(rel);
    let hash = prevEntry?.hash;
    if (!hash) {
      const abs = path.join(config.vaultDir, ...rel.split("/"));
      if (existsSync(abs)) hash = hashFile(abs);
    }
    next.assets[rel] = {
      size: f?.size ?? prevEntry?.size ?? 0,
      mtimeMs: f?.mtimeMs ?? prevEntry?.mtimeMs ?? 0,
      hash: hash ?? "",
      referencedBy: refs,
    };
  }

  saveManifest(config.stateDir, next);
}
