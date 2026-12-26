import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type {
  CanvasListItem,
  ContentData,
  PublishedNote,
  TagInfo,
} from "@/engine/types";
import { tagSlug } from "@/engine/urls";

/**
 * The generated content island.
 *
 * `my-quartz sync` rewrites `content.json` after every vault scan; this
 * module is the single typed entry point the website imports so the rest of
 * the app never touches the raw JSON.
 *
 * The JSON file is generated and git-ignored; on a fresh checkout (before
 * the first sync) it does not exist yet, so we fall back to an empty vault.
 */
function loadRaw(): ContentData {
  const file = path.join(process.cwd(), "src", "content", "content.json");
  if (existsSync(file)) {
    return JSON.parse(readFileSync(file, "utf8")) as ContentData;
  }
  return {
    version: 1,
    generatedAt: new Date(0).toISOString(),
    site: { title: "my-quartz" },
    features: {
      search: true,
      graph: true,
      backlinks: true,
      tags: true,
      darkMode: true,
    },
    notes: [],
    canvases: [],
    tags: [],
    noteCount: 0,
    hasMermaid: false,
    assetBase: "",
  };
}

export const content = loadRaw();

/** Notes indexed by slug for O(1) lookups. */
export const bySlug: ReadonlyMap<string, PublishedNote> = new Map(
  content.notes.map((n) => [n.slug, n])
);
export const byCanvasSlug = new Map(content.canvases.map((canvas) => [canvas.slug, canvas]));

/** Find a tag by the URL path segment used for /tags/<slug>/. */
export function tagBySlugPath(p: string): TagInfo | undefined {
  return content.tags.find((t) => tagSlug(t.tag) === p.toLowerCase());
}

/** True when a note has content worth showing (used for empty-state UI). */
export function isEmptyVault(): boolean {
  return content.noteCount === 0;
}

/** A note slimmed down to what list UIs need (safe to pass to client components). */
export interface NoteListItem {
  slug: string;
  title: string;
  description?: string;
  modifiedAt: string;
  readingTime: number;
  pinned?: boolean;
}

export function noteListItem(n: PublishedNote): NoteListItem {
  return {
    slug: n.slug,
    title: n.title,
    description: n.description,
    modifiedAt: n.modifiedAt,
    readingTime: n.readingTime,
    pinned: n.pinned,
  };
}

/** Sidebar data: pinned/recent notes (already sorted in content) + tags. */
export function sidebarData() {
  return {
    notes: content.notes.map(noteListItem).slice(0, 12),
    tags: content.tags.slice(0, 15),
    canvases: content.canvases.map(
      ({ slug, title }): CanvasListItem => ({ slug, title })
    ),
  };
}
