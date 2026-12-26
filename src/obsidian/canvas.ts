import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type {
  CanvasEdge,
  CanvasNode,
  CanvasPage,
  CanvasSide,
  VaultFile,
} from "../engine/types";
import type { NoteMeta } from "./meta";
import { AssetIndex, CanvasIndex, NoteIndex } from "./resolve";
import { renderMarkdown } from "../engine/render";
import type { ObsidianRenderContext } from "./remark/remark-obsidian";
import { ASSET_BASE } from "../engine/content";
import { canvasUrl, noteUrl } from "../engine/urls";

const SIDES = new Set<CanvasSide>(["top", "right", "bottom", "left"]);
const NODE_TYPES = new Set(["text", "file", "link", "group"]);
const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "avif", "bmp", "ico"]);

export interface ParsedCanvas {
  canvas: CanvasPage;
  hash: string;
}

function invalidCanvas(file: VaultFile, detail: string): Error {
  return new Error(`Invalid canvas file "${file.relPath}": ${detail}`);
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function requiredString(value: unknown, field: string, file: VaultFile): string {
  if (typeof value !== "string" || value.length === 0) {
    throw invalidCanvas(file, `expected "${field}" to be a non-empty string`);
  }
  return value;
}

function requiredNumber(value: unknown, field: string, file: VaultFile): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw invalidCanvas(file, `expected "${field}" to be a finite number`);
  }
  return value;
}

function optionalString(value: unknown, field: string, file: VaultFile): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw invalidCanvas(file, `expected "${field}" to be a string`);
  }
  return value;
}

function optionalSide(value: unknown, field: string, file: VaultFile): CanvasSide | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !SIDES.has(value as CanvasSide)) {
    throw invalidCanvas(file, `expected "${field}" to be a canvas side`);
  }
  return value as CanvasSide;
}

function resolveAssetUrl(relPath: string): string {
  return `${ASSET_BASE}/${relPath.split("/").map(encodeURIComponent).join("/")}`;
}

function externalUrl(url: string): string | undefined {
  try {
    const parsed = new URL(url);
    return ["http:", "https:", "mailto:"].includes(parsed.protocol) ? url : undefined;
  } catch {
    return undefined;
  }
}

export async function parseCanvasFile(
  file: VaultFile,
  noteIndex: NoteIndex,
  assetIndex: AssetIndex,
  canvasIndex: CanvasIndex,
  noteMeta: Map<string, NoteMeta>
): Promise<ParsedCanvas> {
  const source = readFileSync(file.absPath, "utf8");
  let rawValue: unknown;
  try {
    rawValue = JSON.parse(source) as unknown;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw invalidCanvas(file, `could not parse JSON: ${detail}`);
  }

  const raw = record(rawValue);
  if (!raw || !Array.isArray(raw.nodes)) {
    throw invalidCanvas(file, 'expected an object containing a "nodes" array');
  }
  const rawEdges = raw.edges ?? [];
  if (!Array.isArray(rawEdges)) {
    throw invalidCanvas(file, 'expected "edges" to be an array');
  }

  const ids = new Set<string>();
  const assets = new Set<string>();
  const noteDir = path.posix.dirname(file.relPath);
  const ctx: ObsidianRenderContext = {
    noteIndex,
    assetIndex,
    canvasIndex,
    noteMeta,
    noteDir,
    assetBase: ASSET_BASE,
    onAssetRef: (_ref, resolved) => {
      if (resolved) assets.add(resolved);
    },
    onNoteLink: () => {},
    onTag: () => {},
  };

  const nodes: CanvasNode[] = [];
  for (const value of raw.nodes) {
    const node = record(value);
    if (!node) throw invalidCanvas(file, "every node must be an object");

    const id = requiredString(node.id, "node.id", file);
    if (ids.has(id)) throw invalidCanvas(file, `duplicate node id "${id}"`);
    ids.add(id);

    if (typeof node.type !== "string" || !NODE_TYPES.has(node.type)) {
      throw invalidCanvas(file, `node "${id}" has an unsupported type`);
    }
    const type = node.type as CanvasNode["type"];
    const x = requiredNumber(node.x, "node.x", file);
    const y = requiredNumber(node.y, "node.y", file);
    const width = requiredNumber(node.width, "node.width", file);
    const height = requiredNumber(node.height, "node.height", file);
    if (width <= 0 || height <= 0) {
      throw invalidCanvas(file, `node "${id}" must have positive dimensions`);
    }

    const text = optionalString(node.text, "node.text", file);
    const label = optionalString(node.label, "node.label", file);
    const fileRef = optionalString(node.file, "node.file", file);
    const url = optionalString(node.url, "node.url", file);
    const color = optionalString(node.color, "node.color", file);
    const result: CanvasNode = { id, type, x, y, width, height, color, label };

    if (type === "text" || type === "group") {
      result.text = type === "group" ? label ?? text ?? "" : text ?? "";
      if (type === "text" && result.text) {
        const rendered = await renderMarkdown(result.text, ctx);
        result.html = rendered.html;
      }
    } else if (type === "file") {
      result.file = requiredString(fileRef, "node.file", file);
      const asset = assetIndex.resolve(result.file, noteDir);
      if (asset) {
        assets.add(asset);
        result.href = resolveAssetUrl(asset);
        const ext = path.posix.extname(asset).slice(1).toLowerCase();
        if (IMAGE_EXTENSIONS.has(ext)) result.imageUrl = result.href;
      } else {
        const noteSlug = noteIndex.resolve(result.file);
        if (noteSlug) result.href = noteUrl(noteSlug);
        else {
          const canvasSlug = canvasIndex.resolve(result.file, noteDir);
          if (canvasSlug) result.href = canvasUrl(canvasSlug);
        }
      }
    } else {
      result.url = url;
      result.href = url ? externalUrl(url) : undefined;
    }
    nodes.push(result);
  }

  const edges: CanvasEdge[] = [];
  const edgeIds = new Set<string>();
  for (const value of rawEdges) {
    const edge = record(value);
    if (!edge) throw invalidCanvas(file, "every edge must be an object");
    const id = requiredString(edge.id, "edge.id", file);
    if (edgeIds.has(id)) throw invalidCanvas(file, `duplicate edge id "${id}"`);
    edgeIds.add(id);
    const fromNode = requiredString(edge.fromNode, "edge.fromNode", file);
    const toNode = requiredString(edge.toNode, "edge.toNode", file);
    if (!ids.has(fromNode) || !ids.has(toNode)) {
      throw invalidCanvas(file, `edge "${id}" references an unknown node`);
    }
    const fromEnd = optionalString(edge.fromEnd, "edge.fromEnd", file);
    const toEnd = optionalString(edge.toEnd, "edge.toEnd", file);
    if (fromEnd !== undefined && fromEnd !== "none" && fromEnd !== "arrow") {
      throw invalidCanvas(file, `edge "${id}" has an invalid fromEnd`);
    }
    if (toEnd !== undefined && toEnd !== "none" && toEnd !== "arrow") {
      throw invalidCanvas(file, `edge "${id}" has an invalid toEnd`);
    }
    edges.push({
      id,
      fromNode,
      toNode,
      fromSide: optionalSide(edge.fromSide, "edge.fromSide", file),
      toSide: optionalSide(edge.toSide, "edge.toSide", file),
      fromEnd,
      toEnd,
      label: optionalString(edge.label, "edge.label", file),
      color: optionalString(edge.color, "edge.color", file),
    });
  }

  const slug = file.relPath.replace(/\.canvas$/i, "");
  return {
    canvas: {
      slug,
      title: path.posix.basename(slug),
      modifiedAt: new Date(file.mtimeMs).toISOString(),
      nodes,
      edges,
      assets: [...assets],
    },
    hash: createHash("sha256").update(source).digest("hex"),
  };
}
