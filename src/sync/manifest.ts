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
  /** Slugs of notes referencing this asset (used to invalidate renders). */
  referencedBy: string[];
}

export interface Manifest {
  version: 1;
  /** Index signature: identifies the set of resolvable names (notes + aliases). */
  indexSignature: string;
  notes: Record<string, NoteManifestEntry>;
  assets: Record<string, AssetManifestEntry>;
}

const EMPTY: Manifest = { version: 1, indexSignature: "", notes: {}, assets: {} };

export function loadManifest(stateDir: string): Manifest {
  const file = path.join(stateDir, "manifest.json");
  if (!existsSync(file)) return { ...EMPTY, notes: {}, assets: {} };
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as Manifest;
    return {
      version: 1,
      indexSignature: raw.indexSignature ?? "",
      notes: raw.notes ?? {},
      assets: raw.assets ?? {},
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
