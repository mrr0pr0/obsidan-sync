import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export interface ManifestEntry {
  size: number;
  mtimeMs: number;
  /** SHA-256 of the file content. */
  hash: string;
}

export interface NoteManifestEntry extends ManifestEntry {
  slug: string;
  /** Attachments referenced by this note (vault-relative). */
  assets: string[];
}

export interface AssetManifestEntry extends ManifestEntry {
  /** Note slugs or canvas:<slug> values referencing this asset. */
  referencedBy: string[];
}

export interface CanvasManifestEntry extends ManifestEntry {
  slug: string;
  assets: string[];
}

export interface Manifest {
  version: 1;
  /** Index signature: identifies the set of resolvable names (notes + aliases). */
  indexSignature: string;
  notes: Record<string, NoteManifestEntry>;
  assets: Record<string, AssetManifestEntry>;
  canvases: Record<string, CanvasManifestEntry>;
}

const EMPTY: Manifest = {
  version: 1,
  indexSignature: "",
  notes: {},
  assets: {},
  canvases: {},
};

export function loadManifest(stateDir: string): Manifest {
  const file = path.join(stateDir, "manifest.json");
  if (!existsSync(file)) return { ...EMPTY, notes: {}, assets: {}, canvases: {} };
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as Manifest;
    return {
      version: 1,
      indexSignature: raw.indexSignature ?? "",
      notes: raw.notes ?? {},
      assets: raw.assets ?? {},
      canvases: raw.canvases ?? {},
    };
  } catch {
    return { ...EMPTY, notes: {}, assets: {} };
  }
}

export function saveManifest(stateDir: string, manifest: Manifest): void {
  mkdirSync(stateDir, { recursive: true });
  const file = path.join(stateDir, "manifest.json");
  writeFileSync(file, JSON.stringify(manifest, null, 2));
}
