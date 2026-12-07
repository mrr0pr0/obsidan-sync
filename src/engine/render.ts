import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import rehypeSlug from "rehype-slug";
import rehypePrism from "rehype-prism-plus";
import type { Element, Root } from "hast";
import { remarkObsidian, type ObsidianRenderContext } from "../obsidian/remark/remark-obsidian";
import { rehypeCallout } from "../obsidian/rehype/rehype-callout";
import { rehypeMermaid } from "../obsidian/rehype/rehype-mermaid";
import type { TocItem } from "./types";

/** Adds data-lang to <pre> so the CSS can show a language badge. */
function rehypeCodeLang() {
  return (tree: Root) => {
    walkNode(tree);
  };
  function walkNode(node: Root | Element) {
    if (node.type === "element" && node.tagName === "pre") {
      const code = node.children.find(
        (c): c is Element => c.type === "element" && c.tagName === "code"
      );
      if (code) {
        const cls = (code.properties?.className ?? []) as string[];
        const lang = cls.find((c) => c.startsWith("language-"));
        if (lang && lang !== "language-mermaid") {
          node.properties = { ...node.properties, "data-lang": lang.slice("language-".length) };
        }
      }
    }
    for (const child of node.children) {
      if (child.type === "element") walkNode(child);
    }
  }
}

export interface RenderResult {
  html: string;
  toc: TocItem[];
  hasMermaid: boolean;
}

const HEADING_RE = /<h([1-3])\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g;

function extractToc(html: string): TocItem[] {
  const toc: TocItem[] = [];
  for (const m of html.matchAll(HEADING_RE)) {
    const text = m[3]
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#x27;/g, "'")
      .trim();
    toc.push({ level: Number(m[1]), id: m[2], text });
  }
  return toc;
}

/**
 * Convert raw Markdown (frontmatter already stripped) to published HTML.
 */
export async function renderMarkdown(content: string, ctx: ObsidianRenderContext): Promise<RenderResult> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm, { singleTilde: false })
    .use(remarkObsidian, ctx)
    // allowDangerousHtml must reach mdast-util-to-hast (via remark-rehype):
    // without it, mdast `html` nodes (obsidian embeds, attachments, note
    // embeds) are silently dropped instead of becoming hast `raw` nodes.
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeCallout)
    // Before rehype-prism: mermaid code blocks still hold raw text, and the
    // plugin removes them so prism never highlights them.
    .use(rehypeMermaid)
    .use(rehypePrism, { ignoreMissing: true })
    .use(rehypeCodeLang)
    .use(rehypeSlug)
    .use(rehypeStringify, { allowDangerousHtml: true })
    .process(content);

  const html = String(file);
  return {
    html,
    toc: extractToc(html),
    hasMermaid: /<div class="mermaid"/.test(html),
  };
}
