import type { Element, Root } from "hast";
import { h } from "hastscript";

/**
 * rehype plugin that turns ```mermaid code blocks into <div class="mermaid">
 * elements. The browser-side mermaid runtime (loaded in the layout when any
 * note contains a diagram) renders them.
 */
export function rehypeMermaid() {
  return (tree: Root) => {
    walk(tree, null);
  };
}

function codeText(el: Element): string {
  return el.children
    .map((c) => (c.type === "text" ? c.value : ""))
    .join("");
}

function isMermaidCode(code: Element): boolean {
  const cls = (code.properties?.className ?? []) as string[];
  return cls.includes("language-mermaid");
}

function walk(node: { type: string; tagName?: string; children?: unknown[]; parent?: Element }, parent: Element | null): void {
  const el = node as Element;
  if (el.type === "element") {
    if (el.tagName === "pre" && parent) {
      const code = el.children.find((c) => c.type === "element" && c.tagName === "code") as Element | undefined;
      if (code && isMermaidCode(code)) {
        const text = codeText(code);
        const div = h("div", { className: "mermaid" }, text);
        parent.children = parent.children.map((c) => (c === el ? div : c));
        return;
      }
    }
  }
  // Recurse from the root too — the root is not an "element" node, so the
  // traversal has to continue unconditionally.
  for (const child of el.children ?? []) {
    walk(child as Element, el);
  }
}
