import type {
  CanvasPage,
  ContentData,
  PublishedNote,
  ResolvedConfig,
  RenderedNote,
  TagInfo,
} from "./types";

/** Attachments are staged in `public` for dev and included in static exports. */
export const ASSET_BASE = "/my-quartz-assets";

/** Assemble the publishable content model (what the website reads). */
export function assembleContent(
  notes: RenderedNote[],
  canvases: CanvasPage[],
  config: ResolvedConfig
): ContentData {
  const bySlug = new Map<string, PublishedNote>();

  // Compute backlinks from the resolved link graph.
  const incoming = new Map<string, Set<string>>();
  for (const note of notes) {
    for (const target of note.links) {
      if (!incoming.has(target)) incoming.set(target, new Set());
      incoming.get(target)!.add(note.slug);
    }
  }

  const published: PublishedNote[] = notes.map((n) => ({
    ...n,
    backlinks: [...(incoming.get(n.slug) ?? [])],
  }));
  for (const n of published) bySlug.set(n.slug, n);

  // Drop links that point at notes that no longer exist (safety net).
  for (const n of published) {
    n.links = n.links.filter((l) => bySlug.has(l));
  }

  const sorted = [...published].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.modifiedAt.localeCompare(a.modifiedAt);
  });

  // Aggregate tags.
  const tagMap = new Map<string, TagInfo>();
  for (const note of sorted) {
    for (const tag of note.tags) {
      const key = tag.toLowerCase();
      let info = tagMap.get(key);
      if (!info) {
        info = { tag: key, label: tag, count: 0, notes: [] };
        tagMap.set(key, info);
      }
      info.count += 1;
      info.notes.push(note.slug);
    }
  }
  const tags = [...tagMap.values()].sort((a, b) =>
    b.count !== a.count ? b.count - a.count : a.tag.localeCompare(b.tag)
  );

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    site: config.site,
    features: config.features,
    notes: sorted,
    canvases,
    tags,
    noteCount: sorted.length,
    hasMermaid: sorted.some((n) => n.hasMermaid),
    assetBase: ASSET_BASE,
  };
}
