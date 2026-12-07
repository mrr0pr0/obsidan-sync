import type { ContentData, ResolvedConfig } from "./types";
import { noteUrl } from "./urls";

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Generate an RSS 2.0 feed of the most recently updated notes. */
export function buildRss(data: ContentData, config: ResolvedConfig): string {
  const base = (config.site.url ?? "/").replace(/\/$/, "");
  const items = data.notes
    .slice()
    .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt))
    .slice(0, 25)
    .map((n) => {
      const url = `${base}${noteUrl(n.slug)}`;
      return [
        "    <item>",
        `      <title>${escapeXml(n.title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <pubDate>${new Date(n.modifiedAt).toUTCString()}</pubDate>`,
        n.description ? `      <description>${escapeXml(n.description)}</description>` : "",
        `      <content:encoded><![CDATA[${n.html}]]></content:encoded>`,
        "    </item>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(config.site.title)}</title>
    <link>${escapeXml(base + "/")}</link>
    <description>${escapeXml(config.site.description ?? config.site.title)}</description>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${escapeXml(base + "/rss.xml")}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`;
}
