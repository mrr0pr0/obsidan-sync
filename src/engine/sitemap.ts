import type { ContentData, ResolvedConfig } from "./types";
import { CANVASES_URL, GRAPH_URL, canvasUrl, noteUrl, tagUrl } from "./urls";

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Generate a sitemap.xml covering home, notes, canvases, tags and graph. */
export function buildSitemap(data: ContentData, config: ResolvedConfig): string {
  const base = (config.site.url ?? "/").replace(/\/$/, "");
  const urls: Array<{ loc: string; lastmod?: string }> = [
    { loc: base + "/" },
    ...data.notes.map((n) => ({ loc: base + noteUrl(n.slug), lastmod: n.modifiedAt })),
    ...(data.canvases.length > 0
      ? [
          { loc: base + CANVASES_URL },
          ...data.canvases.map((canvas) => ({
            loc: base + canvasUrl(canvas.slug),
            lastmod: canvas.modifiedAt,
          })),
        ]
      : []),
    ...(config.features.tags ? data.tags.map((t) => ({ loc: base + tagUrl(t.tag) })) : []),
    ...(config.features.graph ? [{ loc: base + GRAPH_URL }] : []),
  ];

  const body = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n${
          u.lastmod ? `    <lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>\n` : ""
        }  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>
`;
}
