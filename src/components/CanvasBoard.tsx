import type { CSSProperties } from "react";
import Image from "next/image";
import type { CanvasEdge, CanvasNode, CanvasPage, CanvasSide } from "@/engine/types";

const PADDING = 48;
const NODE_COLORS: Record<string, string> = {
  "1": "#fb7185",
  "2": "#fbbf24",
  "3": "#4ade80",
  "4": "#38bdf8",
  "5": "#818cf8",
  "6": "#e879f9",
};

function nodeColor(color: string | undefined): string | undefined {
  if (!color) return undefined;
  return NODE_COLORS[color] ?? (/^#[\da-f]{3,8}$/i.test(color) ? color : undefined);
}

function point(node: CanvasNode, side: CanvasSide | undefined, from: boolean) {
  switch (side ?? (from ? "right" : "left")) {
    case "top":
      return { x: node.x + node.width / 2, y: node.y };
    case "right":
      return { x: node.x + node.width, y: node.y + node.height / 2 };
    case "bottom":
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case "left":
      return { x: node.x, y: node.y + node.height / 2 };
  }
}

function edgePath(edge: CanvasEdge, nodes: Map<string, CanvasNode>, minX: number, minY: number) {
  const from = nodes.get(edge.fromNode);
  const to = nodes.get(edge.toNode);
  if (!from || !to) return null;
  const start = point(from, edge.fromSide, true);
  const end = point(to, edge.toSide, false);
  const x1 = start.x - minX + PADDING;
  const y1 = start.y - minY + PADDING;
  const x2 = end.x - minX + PADDING;
  const y2 = end.y - minY + PADDING;
  return {
    d: `M ${x1} ${y1} L ${x2} ${y2}`,
    labelX: (x1 + x2) / 2,
    labelY: (y1 + y2) / 2 - 6,
  };
}

function CanvasNodeView({
  node,
  minX,
  minY,
}: {
  node: CanvasNode;
  minX: number;
  minY: number;
}) {
  const color = nodeColor(node.color);
  const style: CSSProperties = {
    position: "absolute",
    zIndex: node.type === "group" ? 0 : 1,
    left: node.x - minX + PADDING,
    top: node.y - minY + PADDING,
    width: node.width,
    height: node.height,
    ...(color
      ? {
          borderColor: color,
          backgroundColor: `color-mix(in srgb, ${color} 12%, var(--bg-card))`,
        }
      : {}),
  };

  if (node.type === "group") {
    return (
      <div className="canvas-node canvas-group" style={style}>
        {(node.label || node.text) && (
          <span className="canvas-group-label">{node.label ?? node.text}</span>
        )}
      </div>
    );
  }

  const fileContent = (
    <>
      {node.imageUrl ? (
        <Image
          src={node.imageUrl}
          alt={node.file ?? ""}
          width={Math.round(node.width)}
          height={Math.round(node.height)}
          unoptimized
        />
      ) : (
        <span className="canvas-file-icon" aria-hidden>▧</span>
      )}
      <span>{node.file?.split("/").pop()}</span>
    </>
  );

  return (
    <div className="canvas-node" style={style}>
      {node.type === "text" && node.html ? (
        <div className="canvas-node-text prose" dangerouslySetInnerHTML={{ __html: node.html }} />
      ) : node.type === "file" ? (
        node.href ? (
          <a className="canvas-file-link" href={node.href}>{fileContent}</a>
        ) : (
          <div className="canvas-file-link">{fileContent}</div>
        )
      ) : node.type === "link" ? (
        node.href ? (
          <a className="canvas-link-node" href={node.href} target="_blank" rel="noopener noreferrer">
            {node.url}
          </a>
        ) : (
          <span className="canvas-link-node">{node.url}</span>
        )
      ) : null}
    </div>
  );
}

export default function CanvasBoard({ canvas }: { canvas: CanvasPage }) {
  const nodes = new Map(canvas.nodes.map((node) => [node.id, node]));
  const minX = Math.min(0, ...canvas.nodes.map((node) => node.x));
  const minY = Math.min(0, ...canvas.nodes.map((node) => node.y));
  const maxX = Math.max(640, ...canvas.nodes.map((node) => node.x + node.width));
  const maxY = Math.max(360, ...canvas.nodes.map((node) => node.y + node.height));
  const width = maxX - minX + PADDING * 2;
  const height = maxY - minY + PADDING * 2;
  const boardStyle: CSSProperties = {
    position: "relative",
    minWidth: "100%",
    width,
    height,
  };

  return (
    <div
      className="canvas-board-scroll"
      role="region"
      aria-label={`${canvas.title} canvas`}
      tabIndex={0}
    >
      <div className="canvas-board" style={boardStyle}>
        {canvas.nodes
          .filter((node) => node.type === "group")
          .map((node) => (
            <CanvasNodeView key={node.id} node={node} minX={minX} minY={minY} />
          ))}
        <svg
          className="canvas-edges"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            zIndex: 0,
            overflow: "visible",
            pointerEvents: "none",
          }}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="canvas-arrow"
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke" />
            </marker>
          </defs>
          {canvas.edges.map((edge) => {
            const path = edgePath(edge, nodes, minX, minY);
            if (!path) return null;
            return (
              <g key={edge.id}>
                <path
                  d={path.d}
                  className="canvas-edge"
                  stroke={nodeColor(edge.color) ?? "var(--fg-muted)"}
                  markerStart={edge.fromEnd === "arrow" ? "url(#canvas-arrow)" : undefined}
                  markerEnd={edge.toEnd !== "none" ? "url(#canvas-arrow)" : undefined}
                />
                {edge.label && (
                  <text className="canvas-edge-label" x={path.labelX} y={path.labelY}>
                    {edge.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {canvas.nodes
          .filter((node) => node.type !== "group")
          .map((node) => (
            <CanvasNodeView key={node.id} node={node} minX={minX} minY={minY} />
          ))}
      </div>
    </div>
  );
}
