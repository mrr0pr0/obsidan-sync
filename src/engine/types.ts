/**
 * Shared types for the my-quartz engine, sync engine and website.
 */

export interface SiteConfig {
  title: string;
  description?: string;
  /** Absolute base URL of the hosted site, used in RSS/sitemap. */
  url?: string;
}

export interface SyncConfig {
  /**
   * Kept for compatibility with the Quartz-style config.
   * In practice the command decides: `sync` is manual, `watch` is automatic.
   */
  mode?: "manual" | "watch";
  /** Debounce in milliseconds for watch mode. */
  debounce?: number;
}

export interface FeatureFlags {
  search?: boolean;
  graph?: boolean;
  backlinks?: boolean;
  tags?: boolean;
  darkMode?: boolean;
}

export interface MyQuartzConfig {
  /** Path to the Obsidian vault (directory containing the notes). */
  vault: string;
  /** Where the generated website is written. Defaults to "./public". */
  output?: string;
  site: SiteConfig;
  sync?: SyncConfig;
  /** Glob patterns (relative to the vault root) that must never be copied. */
  exclude?: string[];
  features?: FeatureFlags;
}

/** A fully resolved configuration used by the engine. */
export interface ResolvedConfig {
  /** Project root (directory containing package.json). */
  rootDir: string;
  /** Absolute path to the Obsidian vault directory. */
  vaultDir: string;
  /** Absolute path to the vault directory, resolved through symlinks. */
  vaultRealDir: string;
  /** Absolute path to the generated website output directory. */
  outputDir: string;
  /** Directory for internal state (manifest, cache). Never published. */
  stateDir: string;
  /** Directory for the incremental render cache. Never published. */
  cacheDir: string;
  configPath: string;
  site: SiteConfig;
  sync: SyncConfig;
  /** Exclusion globs, defaults always included. */
  exclude: string[];
  features: Required<FeatureFlags>;
}

/** A single file found while scanning the vault. */
export interface VaultFile {
  /** Vault-relative path using forward slashes, e.g. "Notes/idea.md". */
  relPath: string;
  /** Absolute path on disk. */
  absPath: string;
  size: number;
  mtimeMs: number;
  /** true when this is a Markdown note, false for attachments. */
  isNote: boolean;
  /** SHA-256 of the file content (only computed when mtime/size changed). */
  hash?: string;
}

export interface TocItem {
  level: number;
  id: string;
  text: string;
}

/** A note after conversion, ready for the content model. */
export interface RenderedNote {
  /** Vault-relative path without extension, e.g. "Notes/idea". */
  slug: string;
  title: string;
  description?: string;
  /** Converted body HTML. */
  html: string;
  toc: TocItem[];
  tags: string[];
  /** Slugs of notes this note links to (resolved). */
  links: string[];
  /** Vault-relative paths of attachments this note references. */
  assets: string[];
  createdAt?: string;
  modifiedAt: string;
  wordCount: number;
  readingTime: number;
  pinned?: boolean;
  /** Raw frontmatter (safe subset kept for display purposes). */
  frontmatter: Record<string, unknown>;
  /** true when the note contains mermaid diagrams. */
  hasMermaid: boolean;
  /** SHA-256 of the source file. */
  hash: string;
}

/** The final published note record (what the website reads). */
export interface PublishedNote extends RenderedNote {
  /** Slugs of notes that link to this one. */
  backlinks: string[];
}

export interface TagInfo {
  /** Canonical (lower-cased) tag. */
  tag: string;
  /** Display tag as written in notes (preserves the first casing seen). */
  label: string;
  count: number;
  /** Slugs of notes carrying this tag, most recent first. */
  notes: string[];
}

/** Shape of the generated `src/content/content.json` island. */
export interface ContentData {
  version: 1;
  generatedAt: string;
  site: SiteConfig;
  features: Required<FeatureFlags>;
  notes: PublishedNote[];
  tags: TagInfo[];
  noteCount: number;
  hasMermaid: boolean;
  /**
   * Base path of copied attachments in the published site. Empty string:
   * attachments keep their vault-relative path at the site root.
   */
  assetBase: string;
}

/** Result of one synchronization run. */
export interface SyncSummary {
  connected: boolean;
  newNotes: string[];
  updatedNotes: string[];
  removedNotes: string[];
  updatedAssets: string[];
  removedAssets: string[];
  /** Vault-relative paths skipped because they are symlinks pointing outside the vault. */
  skippedUnsafe: string[];
  totalNotes: number;
  dryRun: boolean;
  durationMs: number;
}
