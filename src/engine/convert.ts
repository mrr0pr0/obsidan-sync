import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { VaultFile, RenderedNote } from "./types";
import type { ObsidianRenderContext } from "../obsidian/remark/remark-obsidian";
import { parseNoteSource } from "../obsidian/meta";
import { renderMarkdown } from "./render";

/**
 * Fully convert one vault note into a publishable note record.
 *
 * Pure function: all resolution happens through the provided context so the
 * result can be cached by content hash.
 */
export async function convertNote(
  file: VaultFile,
  ctx: ObsidianRenderContext
): Promise<RenderedNote> {
  const raw = readFileSync(file.absPath, "utf8");
  const hash = createHash("sha256").update(raw).digest("hex");
  const meta = parseNoteSource(raw, file.relPath, file.mtimeMs);
  meta.hash = hash;

  const assets = new Set<string>();
  const links = new Set<string>();
  const tags = new Set<string>();

  const subCtx: ObsidianRenderContext = {
    ...ctx,
    noteDir: path.posix.dirname(file.relPath),
    onAssetRef: (_ref, resolved) => {
      if (resolved) assets.add(resolved);
    },
    onNoteLink: (slug) => {
      if (slug) links.add(slug);
    },
    onTag: (tag) => {
      tags.add(tag.toLowerCase());
    },
  };

  const { html, toc, hasMermaid } = await renderMarkdown(meta.content, subCtx);

  const allTags = [...new Set([...meta.tags.map((t) => t.toLowerCase()), ...tags])];

  return {
    slug: meta.slug,
    title: meta.title,
    description: meta.description,
    html,
    toc,
    tags: allTags,
    links: [...links],
    assets: [...assets],
    createdAt: meta.createdAt,
    modifiedAt: meta.modifiedAt,
    wordCount: meta.wordCount,
    readingTime: meta.readingTime,
    pinned: meta.pinned,
    frontmatter: meta.frontmatter,
    hasMermaid,
    hash,
  };
}

/** Hash a file's content without loading it twice (used for change detection). */
export function hashFile(absPath: string): string {
  return createHash("sha256").update(readFileSync(absPath)).digest("hex");
}
