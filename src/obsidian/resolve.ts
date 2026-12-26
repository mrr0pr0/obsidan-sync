import path from "node:path";
import type { VaultFile } from "../engine/types";

/** One resolvable note in the vault. */
export interface NoteIndexEntry {
  /** Vault-relative path without extension. */
  slug: string;
  /** Lower-cased lookup keys: file name, relative path, aliases. */
  keys: string[];
}

/**
 * Index of notes used to resolve [[wiki-links]].
 * Built from file names, relative paths and frontmatter aliases.
 */
export class NoteIndex {
  private byKey = new Map<string, string>();

  constructor(entries: NoteIndexEntry[]) {
    for (const entry of entries) {
      for (const key of entry.keys) {
        const k = key.trim().toLowerCase();
        if (k && !this.byKey.has(k)) this.byKey.set(k, entry.slug);
      }
    }
  }

  /** Resolve a wiki-link target to a note slug, or null. */
  resolve(target: string): string | null {
    const t = target.trim().toLowerCase();
    if (!t) return null;
    if (this.byKey.has(t)) return this.byKey.get(t)!;
    // Strip an extension if the user wrote one: [[Note.md]]
    const dot = t.lastIndexOf(".");
    if (dot > 0) {
      const stripped = t.slice(0, dot);
      if (this.byKey.has(stripped)) return this.byKey.get(stripped)!;
    }
    // Last path segment, e.g. [[Projects/Deep/Note]] -> [[Note]]
    const base = t.split("/").pop()!;
    if (this.byKey.has(base)) return this.byKey.get(base)!;
    return null;
  }

  get size(): number {
    return new Set(this.byKey.values()).size;
  }
}

/**
 * Index of attachments used to resolve image references and embeds.
 */
export class AssetIndex {
  private byRel = new Map<string, string>(); // relPath (normalized) -> relPath
  private byBase = new Map<string, string[]>(); // basename -> relPaths

  constructor(files: VaultFile[]) {
    for (const f of files) {
      if (f.isNote) continue;
      const rel = normalizeRef(f.relPath);
      this.byRel.set(rel, f.relPath);
      const base = path.posix.basename(rel);
      const list = this.byBase.get(base) ?? [];
      list.push(f.relPath);
      this.byBase.set(base, list);
    }
  }

  /**
   * Resolve a reference from the directory of a note.
   * Tries: relative to note dir, vault-root relative, then unique basename.
   */
  resolve(ref: string, noteDir: string): string | null {
    const clean = normalizeRef(ref);
    if (!clean) return null;

    const candidates: string[] = [];
    if (noteDir) candidates.push(path.posix.join(noteDir, clean));
    candidates.push(clean);

    for (const c of candidates) {
      if (this.byRel.has(c)) return this.byRel.get(c)!;
      // Extension-less reference: [[image]] when only image.png exists.
      for (const [key, value] of this.byRel) {
        if (key === c + "." + extOf(key)) return value;
      }
    }

    // Fall back to a unique basename match (Obsidian "shortest path" behavior).
    const base = path.posix.basename(clean);
    const matches = this.byBase.get(base);
    if (matches && matches.length === 1) return matches[0];

    // ...or a unique basename match when the reference omits the extension.
    const baseNoExt = stripExt(base);
    const candidatesNoExt: string[] = [];
    for (const [k, values] of this.byBase) {
      if (stripExt(k) === baseNoExt) candidatesNoExt.push(...values);
    }
    if (candidatesNoExt.length === 1) return candidatesNoExt[0];

    return null;
  }

  get size(): number {
    return this.byRel.size;
  }
}

/** Index of canvas files so links can target their published board pages. */
export class CanvasIndex {
  private byRel = new Map<string, string>();
  private byBase = new Map<string, Set<string>>();

  constructor(files: VaultFile[]) {
    for (const file of files) {
      if (!file.isCanvas) continue;
      const slug = file.relPath.replace(/\.canvas$/i, "");
      const rel = normalizeRef(file.relPath).toLowerCase();
      const relWithoutExt = rel.replace(/\.canvas$/i, "");
      this.byRel.set(rel, slug);
      this.byRel.set(relWithoutExt, slug);

      const base = path.posix.basename(rel);
      for (const key of [base, base.replace(/\.canvas$/i, "")]) {
        const matches = this.byBase.get(key) ?? new Set<string>();
        matches.add(slug);
        this.byBase.set(key, matches);
      }
    }
  }

  /** Resolve a canvas reference relative to its source file, or by unique name. */
  resolve(ref: string, sourceDir: string): string | null {
    const clean = normalizeRef(ref);
    if (!clean) return null;

    const candidates = sourceDir
      ? [path.posix.join(sourceDir, clean), clean]
      : [clean];
    for (const candidate of candidates) {
      const key = normalizeRef(candidate).toLowerCase();
      const slug =
        this.byRel.get(key) ??
        this.byRel.get(key.replace(/\.canvas$/i, "")) ??
        this.byRel.get(`${key}.canvas`);
      if (slug) return slug;
    }

    const base = path.posix.basename(clean).toLowerCase();
    const matches =
      this.byBase.get(base) ??
      this.byBase.get(base.replace(/\.canvas$/i, ""));
    return matches?.size === 1 ? [...matches][0] : null;
  }
}

function normalizeRef(ref: string): string {
  return ref
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\//, "")
    .split("/")
    .filter((seg) => seg !== "" && seg !== ".")
    .join("/");
}

function extOf(p: string): string {
  const i = p.lastIndexOf(".");
  return i > 0 ? p.slice(i + 1) : "";
}

function stripExt(p: string): string {
  const i = p.lastIndexOf(".");
  return i > 0 ? p.slice(0, i) : p;
}
