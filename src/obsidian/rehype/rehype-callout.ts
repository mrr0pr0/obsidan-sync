import type { Element, ElementContent, Root, Text } from "hast";
import { h } from "hastscript";

const CALLOUT_ICONS: Record<string, string> = {
  note: "📝",
  info: "ℹ️",
  tip: "💡",
  question: "❓",
  success: "✅",
  failure: "❌",
  warning: "⚠️",
  danger: "🚨",
  bug: "🐛",
  example: "📌",
  quote: "💬",
  abstract: "📄",
  todo: "☑️",
  custom: "✨",
};

const CALLOUT_RE = /^\[!([a-zA-Z0-9_-]+)\]([+-]?)\s*(.*)$/;

function hastText(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const n = node as { type: string; value?: string; children?: unknown[] };
  if (n.type === "text") return n.value ?? "";
  if (n.children) return n.children.map(hastText).join("");
  return "";
}

/**
 * rehype plugin that converts Obsidian callouts into styled HTML.
 *
 * Supported forms:
 *   > [!note]
 *   > [!warning] Title text
 *   > [!tip]-  Collapsed by default
 *   > [!faq]+  Expanded by default
 */
export function rehypeCallout() {
  return (tree: Root) => {
    const children: Root["children"] = [];
    for (const child of tree.children) {
      children.push(child.type === "element" ? transform(child) : child);
    }
    tree.children = children;
  };
}

/**
 * Index of the first <p> child of a blockquote. remark-rehype inserts
 * whitespace text nodes between block children, so children[0] is usually
 * a text node and the marker paragraph is found later.
 */
function firstParagraphIndex(blockquote: Element): number {
  return blockquote.children.findIndex(
    (c): c is Element => c.type === "element" && c.tagName === "p"
  );
}

/**
 * Remove the marker line from the marker paragraph in place, preserving any
 * inline formatting that follows it. Returns the (now body-leading)
 * paragraph, or null if nothing meaningful was left behind.
 */
function stripMarkerLine(p: Element): Element | null {
  for (let i = 0; i < p.children.length; i++) {
    const c = p.children[i];
    if (c.type !== "text") continue;
    const idx = (c as Text).value.indexOf("\n");
    if (idx === -1) continue;
    const rest = (c as Text).value.slice(idx + 1);
    const restNode: Text = { type: "text", value: rest };
    p.children = rest ? [restNode, ...p.children.slice(i + 1)] : p.children.slice(i + 1);
    break;
  }
  const meaningful = p.children.some(
    (c) => (c.type === "text" ? (c as Text).value.trim() !== "" : true)
  );
  return meaningful ? p : null;
}

function transform(node: Element): Element {
  const markerIdx = node.tagName === "blockquote" ? firstParagraphIndex(node) : -1;
  const markerText =
    markerIdx >= 0 ? hastText(node.children[markerIdx] as Element) : null;

  // Only the first line can be the callout marker; the rest (if any) is the
  // start of the callout body within the same paragraph.
  const lineEnd = markerText ? markerText.indexOf("\n") : -1;
  const markerLine =
    markerText === null || lineEnd === -1 ? markerText : markerText.slice(0, lineEnd);
  const match = markerLine ? CALLOUT_RE.exec(markerLine) : null;

  if (match) {
    const type = match[1].toLowerCase();
    const collapse = match[2] === "-" ? true : match[2] === "+" ? false : null;
    const title =
      match[3].trim() || type.charAt(0).toUpperCase() + type.slice(1);
    const icon = CALLOUT_ICONS[type] ?? CALLOUT_ICONS.custom;

    const bodyChildren: ElementContent[] = [];
    node.children.forEach((c, i) => {
      if (i === markerIdx) {
        // Marker paragraph with continuation lines: keep them as the first
        // body paragraph (markup preserved).
        if (lineEnd !== -1) {
          const lead = stripMarkerLine(c as Element);
          if (lead) bodyChildren.push(lead);
        }
        return;
      }
      bodyChildren.push(c);
    });
    node.children = bodyChildren;

    const body = h("div", { className: "callout-body" }, node.children);
    const header = [
      h("span", { className: "callout-icon" }, icon),
      h("span", { className: "callout-label" }, title),
    ];

    if (collapse === null) {
      return h("div", { className: ["callout", `callout-${type}`] }, [...header, body]);
    }
    return h(
      "details",
      {
        className: ["callout", `callout-${type}`, "callout-collapsible"],
        open: collapse === false ? true : undefined,
      },
      [h("summary", {}, header), body]
    );
  }

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    if (child.type === "element") {
      node.children[i] = transform(child);
    }
  }
  return node;
}
