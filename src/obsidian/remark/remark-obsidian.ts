import type { Link, Image, Html, Root, RootContent, Text } from "mdast";
import path from "node:path";
import { NoteIndex, AssetIndex, CanvasIndex } from "../resolve";
import type { NoteMeta } from "../meta";
import { canvasUrl } from "../../engine/urls";

/** Image extensions that render inline; everything else becomes a file link. */
const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp", "ico"]);

export interface ObsidianRenderContext {
  noteIndex: NoteIndex;
  assetIndex: AssetIndex;
  canvasIndex: CanvasIndex;
  /** slug -> metadata, used to render note embed cards. */
  noteMeta: Map<string, NoteMeta>;
  /** Vault-relative directory of the note being rendered. */
  noteDir: string;
  /** Base path of published attachments, e.g. "/assets". */
  assetBase: string;
  onAssetRef: (ref: string, resolved: string | null) => void;
  onNoteLink: (slug: string | null) => void;
  onTag: (tag: string) => void;
}

const WIKILINK_RE = /!?\[\[([^\[\]\n]+?)(?:\s*\|\s*([^\[\]\n]+?))?\]\]/g;
const TAG_RE = /(^|[\s(\[{])#([\p{L}\p{N}_-]+(?:\/[\p{L}\p{N}_-]+)*)/gmu;

function extOf(p: string): string {
  const i = p.lastIndexOf(".");
  return i > 0 ? p.slice(i + 1).toLowerCase() : "";
}

function tagSlug(tag: string): string {
  return tag
    .toLowerCase()
    .split("/")
    .map((seg) => encodeURIComponent(seg).replace(/%20/g, "-"))
    .join("-");
}

function headingAnchor(text: string): string {
  return "#" +
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u00c0-\uffff]+/g, "-")
      .replace(/^-+|-+$/g, "");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function attachmentIcon(ext: string): string {
  if (ext === "pdf") return "📄";
  if (["mp3", "wav", "ogg", "m4a", "flac"].includes(ext)) return "🎵";
  if (["mp4", "webm", "mov"].includes(ext)) return "🎬";
  if (IMAGE_EXTS.has(ext)) return "🖼️";
  return "📦";
}

/** Build the HTML for a ![[image]] or ![[file]] embed. */
function embedAssetHtml(assetRel: string, alt: string, ctx: ObsidianRenderContext): string {
  const src = `${ctx.assetBase}/${assetRel.split("/").map(encodeURIComponent).join("/")}`;
  const ext = extOf(assetRel);
  const name = escapeHtml(path.posix.basename(assetRel));
  if (IMAGE_EXTS.has(ext)) {
    return `<figure class="wiki-figure"><img src="${src}" alt="${escapeHtml(alt)}" loading="lazy"></figure>`;
  }
  return `<a class="attachment" href="${src}" target="_blank" rel="noopener"><span class="attachment-icon">${attachmentIcon(ext)}</span><span class="attachment-name">${name}</span></a>`;
}

/** Build the HTML for a ![[Note]] embed. */
function embedNoteHtml(slug: string, meta: NoteMeta | undefined, ctx: ObsidianRenderContext): string {
  const url = `/${slug.split("/").map(encodeURIComponent).join("/")}/`;
  const title = escapeHtml(meta?.title ?? slug);
  const desc = meta?.description ? `<p class="embed-note-desc">${escapeHtml(meta.description)}</p>` : "";
  const tags = (meta?.tags ?? [])
    .slice(0, 3)
    .map((t) => `<a class="tag-link" href="/tags/${tagSlug(t)}/">#${escapeHtml(t.toLowerCase())}</a>`)
    .join("");
  const read = meta ? `${meta.readingTime} min read` : "";
  void ctx;
  return `<aside class="embed-note"><a class="embed-note-title" href="${url}">${title}</a>${desc}<div class="embed-note-meta">${read}${tags ? `<span class="embed-note-tags">${tags}</span>` : ""}</div></aside>`;
}

function embedCanvasHtml(slug: string, label: string): string {
  return `<a class="canvas-embed" href="${canvasUrl(slug)}">${escapeHtml(label)}</a>`;
}

function brokenEmbedHtml(target: string): string {
  return `<span class="broken-link" title="Embed not found">![[${escapeHtml(target)}]]</span>`;
}

function processWikilinks(node: Text, ctx: ObsidianRenderContext): RootContent[] {
  const value = node.value;
  const matches = [...value.matchAll(WIKILINK_RE)];
  if (matches.length === 0) return [node];

  const parts: RootContent[] = [];
  let cursor = 0;
  for (const m of matches) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    if (start > cursor) parts.push(textNode(value.slice(cursor, start)));
    parts.push(wikilinkNode(m, ctx));
    cursor = end;
  }
  if (cursor < value.length) parts.push(textNode(value.slice(cursor)));
  return parts;
}

function textNode(value: string): Text {
  return { type: "text", value };
}

function wikilinkNode(m: RegExpExecArray, ctx: ObsidianRenderContext): RootContent {
  const isEmbed = m[0].startsWith("!");
  let target = m[1].trim();
  const alias = m[2]?.trim();

  // Optional heading anchor: [[Note#Section]]
  let anchor = "";
  const hashIdx = target.indexOf("#");
  if (hashIdx >= 0) {
    anchor = headingAnchor(target.slice(hashIdx + 1));
    target = target.slice(0, hashIdx).trim();
  }

  if (isEmbed) {
    const asset = ctx.assetIndex.resolve(target, ctx.noteDir);
    if (asset) {
      ctx.onAssetRef(target, asset);
      return htmlNode(embedAssetHtml(asset, alias ?? target, ctx));
    }
    const slug = ctx.noteIndex.resolve(target);
    if (slug) {
      ctx.onNoteLink(slug);
      return htmlNode(embedNoteHtml(slug, ctx.noteMeta.get(slug), ctx));
    }
    const canvasSlug = ctx.canvasIndex.resolve(target, ctx.noteDir);
    if (canvasSlug) {
      return htmlNode(embedCanvasHtml(canvasSlug, alias ?? path.posix.basename(canvasSlug)));
    }
    return htmlNode(brokenEmbedHtml(target));
  }

  // Plain link.
  const slug = ctx.noteIndex.resolve(target);
  if (slug) {
    ctx.onNoteLink(slug);
    const url = `/${slug.split("/").map(encodeURIComponent).join("/")}/${anchor}`;
    const label = alias ?? displayLabel(target);
    return linkNode(url, label, "wiki-link");
  }
  const asset = ctx.assetIndex.resolve(target, ctx.noteDir);
  if (asset) {
    ctx.onAssetRef(target, asset);
    const url = `${ctx.assetBase}/${asset.split("/").map(encodeURIComponent).join("/")}${anchor}`;
    const label = alias ?? path.posix.basename(target);
    return linkNode(url, label, "asset-link");
  }
  const canvasSlug = ctx.canvasIndex.resolve(target, ctx.noteDir);
  if (canvasSlug) {
    return linkNode(
      canvasUrl(canvasSlug),
      alias ?? displayLabel(target).replace(/\.canvas$/i, ""),
      "canvas-link"
    );
  }
  return linkNode("#", alias ?? target, "broken-link");
}

function displayLabel(target: string): string {
  return path.posix.basename(target);
}

function linkNode(url: string, label: string, className: string): Link {
  return {
    type: "link",
    url,
    children: [textNode(label)],
    data: { hProperties: { className: [className] } },
  };
}

function htmlNode(value: string): Html {
  return { type: "html", value };
}

function processTags(node: Text, ctx: ObsidianRenderContext): RootContent[] {
  const value = node.value;
  const matches = [...value.matchAll(TAG_RE)];
  if (matches.length === 0) return [node];

  const parts: RootContent[] = [];
  let cursor = 0;
  for (const m of matches) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    const prefix = m[1]; // whitespace / bracket before the #
    if (start + prefix.length > cursor) {
      parts.push(textNode(value.slice(cursor, start + prefix.length)));
    }
    const tag = m[2];
    ctx.onTag(tag);
    parts.push(
      linkNode(`/tags/${tagSlug(tag)}/`, `#${tag}`, "tag-link")
    );
    cursor = end;
  }
  if (cursor < value.length) parts.push(textNode(value.slice(cursor)));
  return parts;
}

/**
 * Resolve standard Markdown links/images against the vault so relative
 * references like [x](../Other.md) or ![a](pic.png) point at the site.
 */
function resolveStandardLink(node: Link | Image, ctx: ObsidianRenderContext): Link | Image | null {
  const url = node.url ?? "";
  if (/^(https?:|mailto:|#|data:)/i.test(url)) return null;

  // Strip hash before resolving.
  const [pathPart, hash = ""] = url.split("#");
  const clean = pathPart.replace(/^\.\//, "");

  if (/\.(md|markdown)$/i.test(clean)) {
    const slug = ctx.noteIndex.resolve(clean);
    if (slug) {
      ctx.onNoteLink(slug);
      node.url = `/${slug.split("/").map(encodeURIComponent).join("/")}/${hash ? `#${hash}` : ""}`;
      return node;
    }
    return null;
  }

  const asset = ctx.assetIndex.resolve(clean, ctx.noteDir);
  if (asset) {
    ctx.onAssetRef(clean, asset);
    node.url = `${ctx.assetBase}/${asset.split("/").map(encodeURIComponent).join("/")}${hash ? `#${hash}` : ""}`;
  } else if (node.type === "link") {
    const canvasSlug = ctx.canvasIndex.resolve(clean, ctx.noteDir);
    if (canvasSlug) node.url = canvasUrl(canvasSlug);
  }
  return node;
}

/**
 * remark plugin implementing Obsidian extensions:
 *  - [[Wiki-Links]] with optional |Alias and #Heading
 *  - ![[Embeds]] for images, attachments and notes
 *  - links and embeds to published canvas pages
 *  - inline #tags
 *  - relative Markdown links/images to vault files
 */
export function remarkObsidian(ctx: ObsidianRenderContext) {
  return (tree: Root) => {
    transformRoot(tree, ctx);
  };
}

function transform(node: RootContent, ctx: ObsidianRenderContext): RootContent[] {
  if (node.type === "text") {
    const afterWikilinks = processWikilinks(node, ctx);
    return afterWikilinks.flatMap((n) => (n.type === "text" ? processTags(n, ctx) : [n]));
  }
  if (node.type === "link" || node.type === "image") {
    const resolved = resolveStandardLink(node, ctx);
    if (resolved !== null) node = resolved;
  }
  // Code blocks and other leaf nodes have no children, so their text is
  // never rewritten. Links are skipped too: their labels may mention
  // #tags, and nesting a link inside a link is invalid HTML.
  if (node.type !== "link" && "children" in node && node.children) {
    // The transform only emits phrasing-level nodes (text/link/html) from
    // text nodes and otherwise keeps the original node, so the result is
    // always valid for the container's declared children type.
    node.children = node.children.flatMap((c) => transform(c, ctx)) as typeof node.children;
  }
  return [node];
}

function transformRoot(tree: Root, ctx: ObsidianRenderContext): void {
  tree.children = tree.children.flatMap((c) => transform(c, ctx));
}
