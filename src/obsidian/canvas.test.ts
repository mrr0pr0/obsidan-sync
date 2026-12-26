import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { VaultFile } from "../engine/types";
import { AssetIndex, CanvasIndex, NoteIndex } from "./resolve";
import { parseCanvasFile } from "./canvas";
import CanvasBoard from "../components/CanvasBoard";
import { renderMarkdown } from "../engine/render";

function writeCanvas(source: string): { dir: string; file: VaultFile } {
  const dir = mkdtempSync(path.join(os.tmpdir(), "my-quartz-canvas-"));
  const absPath = path.join(dir, "board.canvas");
  writeFileSync(absPath, source);
  return {
    dir,
    file: {
      relPath: "Boards/board.canvas",
      absPath,
      size: Buffer.byteLength(source),
      mtimeMs: 1,
      isNote: false,
      isCanvas: true,
    },
  };
}

const noteIndex = new NoteIndex([{ slug: "Projects/Plan", keys: ["Plan", "Projects/Plan"] }]);
const assetIndex = new AssetIndex([
  {
    relPath: "Boards/photo.png",
    absPath: "/vault/Boards/photo.png",
    size: 1,
    mtimeMs: 1,
    isNote: false,
  },
]);
const canvasIndex = new CanvasIndex([
  {
    relPath: "Boards/board.canvas",
    absPath: "/vault/Boards/board.canvas",
    size: 1,
    mtimeMs: 1,
    isNote: false,
    isCanvas: true,
  },
  {
    relPath: "Boards/other.canvas",
    absPath: "/vault/Boards/other.canvas",
    size: 1,
    mtimeMs: 1,
    isNote: false,
    isCanvas: true,
  },
]);

test("renders markdown, resolves file nodes, and keeps canvas connections", async () => {
  const source = JSON.stringify({
    nodes: [
      { id: "text", type: "text", x: -20, y: 10, width: 240, height: 120, text: "See [[Plan]], ![[photo.png]], [[other|Other board]], and ![[other.canvas|Embedded board]]" },
      { id: "image", type: "file", x: 280, y: 10, width: 240, height: 180, file: "photo.png" },
      { id: "note", type: "file", x: 580, y: 10, width: 240, height: 100, file: "Plan.md" },
      { id: "group", type: "group", x: -40, y: 0, width: 900, height: 220, label: "Research" },
      { id: "canvas", type: "file", x: 880, y: 10, width: 240, height: 100, file: "other.canvas" },
    ],
    edges: [
      { id: "edge", fromNode: "text", toNode: "image", fromSide: "right", toSide: "left", label: "illustrates" },
    ],
  });
  const { dir, file } = writeCanvas(source);

  try {
    const { canvas } = await parseCanvasFile(file, noteIndex, assetIndex, canvasIndex, new Map());
    assert.equal(canvas.slug, "Boards/board");
    assert.equal(canvas.nodes[0].html?.includes('href="/Projects/Plan/"'), true);
    assert.equal(canvas.nodes[1].imageUrl, "/my-quartz-assets/Boards/photo.png");
    assert.equal(canvas.nodes[2].href, "/Projects/Plan/");
    assert.equal(canvas.nodes[3].label, "Research");
    assert.equal(canvas.nodes[4].href, "/canvases/Boards/other/");
    assert.equal(canvas.nodes[0].html?.includes('href="/canvases/Boards/other/"'), true);
    assert.equal(canvas.nodes[0].html?.includes('class="canvas-embed"'), true);
    assert.equal(canvas.nodes[0].html?.includes("Embedded board"), true);
    assert.equal(canvas.edges[0].label, "illustrates");
    assert.deepEqual(canvas.assets, ["Boards/photo.png"]);
    const html = renderToStaticMarkup(createElement(CanvasBoard, { canvas }));
    assert.match(html, /canvas-board-scroll/);
    assert.match(html, /canvas-edge/);
    assert.match(html, /Research/);
    assert.match(html, /\/my-quartz-assets\/Boards\/photo\.png/);
    assert.match(html, /position:absolute/);
    assert.match(html, /position:relative/);
    assert.match(html, /role="region"/);
    assert.match(html, /tabindex="0"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("rejects edges that refer to missing nodes with the canvas path in the error", async () => {
  const { dir, file } = writeCanvas(JSON.stringify({
    nodes: [{ id: "only", type: "text", x: 0, y: 0, width: 100, height: 80 }],
    edges: [{ id: "bad", fromNode: "only", toNode: "missing" }],
  }));

  try {
    await assert.rejects(
      parseCanvasFile(file, noteIndex, assetIndex, canvasIndex, new Map()),
      /Invalid canvas file "Boards\/board\.canvas": edge "bad" references an unknown node/
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("resolves wikilinks and Markdown links to published canvas pages", async () => {
  const result = await renderMarkdown(
    "[Other board](../Boards/other.canvas) and [[Boards/other.canvas]]",
    {
      noteIndex,
      assetIndex,
      canvasIndex,
      noteMeta: new Map(),
      noteDir: "Notes",
      assetBase: "/my-quartz-assets",
      onAssetRef: () => {},
      onNoteLink: () => {},
      onTag: () => {},
    }
  );

  assert.equal((result.html.match(/href="\/canvases\/Boards\/other\/"/g) ?? []).length, 2);
});

test("does not turn unsafe link-node protocols into clickable URLs", async () => {
  const { dir, file } = writeCanvas(JSON.stringify({
    nodes: [{ id: "link", type: "link", x: 0, y: 0, width: 200, height: 80, url: "javascript:alert(1)" }],
    edges: [],
  }));

  try {
    const { canvas } = await parseCanvasFile(file, noteIndex, assetIndex, canvasIndex, new Map());
    assert.equal(canvas.nodes[0].href, undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
