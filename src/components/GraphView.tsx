"use client";

import { useEffect, useRef } from "react";
import { noteUrl } from "@/engine/urls";

export interface GraphNodeInput {
  slug: string;
  title: string;
  links: string[];
  pinned?: boolean;
}

interface Node {
  slug: string;
  title: string;
  pinned: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  degree: number;
  r: number;
}

/**
 * Hand-rolled force-directed graph on a <canvas>: repulsion + edge springs +
 * gentle centering. Drag nodes to rearrange, click to open a note.
 */
export default function GraphView({ nodes }: { nodes: GraphNodeInput[] }) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx || nodes.length === 0) return;

    const dpr = Math.max(1, window.devicePixelRatio || 1);
    let width = 0;
    let height = 0;

    const css = new Map<string, string>();
    const cssVar = (name: string, fallback: string) => {
      if (!css.has(name)) {
        css.set(
          name,
          getComputedStyle(document.documentElement).getPropertyValue(name).trim() ||
            fallback
        );
      }
      return css.get(name)!;
    };
    const refreshCss = () => css.clear();
    window.addEventListener("mq-theme-change", refreshCss);

    // ------------------------------------------------------------ build graph
    const idx = new Map<string, number>(nodes.map((n, i) => [n.slug, i]));
    const known = new Set(nodes.map((n) => n.slug));
    const degree = new Array<number>(nodes.length).fill(0);
    const edges: Array<[number, number]> = [];
    nodes.forEach((n, i) => {
      for (const t of n.links) {
        const j = idx.get(t);
        if (j === undefined || j === i || !known.has(t)) continue;
        degree[i] += 1;
        degree[j] += 1;
        edges.push([i, j]);
      }
    });

    const size = () => {
      width = wrap.clientWidth || 1;
      height = wrap.clientHeight || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    size();

    const maxR = Math.min(width, height) / 2.6;
    const nodeList: Node[] = nodes.map((n, i) => {
      const a = (i / nodes.length) * Math.PI * 2 + Math.random() * 0.5;
      const rr = maxR * (0.35 + 0.65 * Math.random());
      return {
        slug: n.slug,
        title: n.title,
        pinned: n.pinned ?? false,
        x: width / 2 + Math.cos(a) * rr,
        y: height / 2 + Math.sin(a) * rr,
        vx: 0,
        vy: 0,
        degree: degree[i],
        r: 4 + Math.min(10, Math.sqrt(degree[i]) * 2.2),
      };
    });

    // ------------------------------------------------------------- simulation
    let alpha = 1;
    let hovered: Node | null = null;
    let dragged: Node | null = null;
    let downX = 0;
    let downY = 0;
    let moved = false;

    const tick = () => {
      const cx = width / 2;
      const cy = height / 2;

      if (alpha > 0.003) {
        const kRep = 2600;
        const kSpring = 0.012;
        const springLen = 90;
        const kCenter = 0.0015;

        for (let i = 0; i < nodeList.length; i++) {
          const a = nodeList[i];
          for (let j = i + 1; j < nodeList.length; j++) {
            const b = nodeList[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const d2 = Math.max(dx * dx + dy * dy, 25);
            const f = (kRep / d2) * alpha;
            const d = Math.sqrt(d2);
            const fx = (dx / d) * f;
            const fy = (dy / d) * f;
            a.vx += fx;
            a.vy += fy;
            b.vx -= fx;
            b.vy -= fy;
          }
        }
        for (const [i, j] of edges) {
          const a = nodeList[i];
          const b = nodeList[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.max(Math.sqrt(dx * dx + dy * dy), 1);
          const f = (d - springLen) * kSpring * alpha;
          const fx = (dx / d) * f;
          const fy = (dy / d) * f;
          a.vx += fx;
          a.vy += fy;
          b.vx -= fx;
          b.vy -= fy;
        }
        for (const n of nodeList) {
          if (n === dragged) continue;
          n.vx += (cx - n.x) * kCenter * alpha;
          n.vy += (cy - n.y) * kCenter * alpha;
          n.vx *= 0.82;
          n.vy *= 0.82;
          n.x += n.vx;
          n.y += n.vy;
        }
        alpha *= 0.995;
      }

      draw();
      raf = requestAnimationFrame(tick);
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const edgeColor = cssVar("--border", "#88888855");
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [i, j] of edges) {
        const a = nodeList[i];
        const b = nodeList[j];
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();

      const fg = cssVar("--fg", "#1f232a");
      const muted = cssVar("--fg-muted", "#626b7a");
      const accent = cssVar("--accent", "#4f46e5");
      const card = cssVar("--bg-card", "#ffffff");

      for (const n of nodeList) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.pinned ? accent : card;
        ctx.fill();
        ctx.lineWidth = n === hovered ? 2.5 : 1.5;
        ctx.strokeStyle = n === hovered ? accent : cssVar("--border", "#888888");
        ctx.stroke();
      }

      // Labels: everything for small graphs, hubs otherwise, hovered always.
      const labelAll = nodeList.length <= 40;
      ctx.font = "12px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "center";
      for (const n of nodeList) {
        if (!labelAll && n.degree < 4 && n !== hovered) continue;
        const label =
          n.title.length > 22 ? n.title.slice(0, 21) + "…" : n.title;
        ctx.fillStyle = n === hovered ? fg : muted;
        ctx.fillText(label, n.x, n.y + n.r + 14);
      }
    };

    // ------------------------------------------------------------ interaction
    const pick = (mx: number, my: number): Node | null => {
      for (let i = nodeList.length - 1; i >= 0; i--) {
        const n = nodeList[i];
        const dx = mx - n.x;
        const dy = my - n.y;
        if (dx * dx + dy * dy <= (n.r + 4) * (n.r + 4)) return n;
      }
      return null;
    };

    const localPos = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const onMove = (e: MouseEvent) => {
      const { x, y } = localPos(e);
      if (dragged) {
        dragged.x = x;
        dragged.y = y;
        dragged.vx = 0;
        dragged.vy = 0;
        alpha = Math.max(alpha, 0.25);
        if (Math.abs(x - downX) + Math.abs(y - downY) > 5) moved = true;
        return;
      }
      hovered = pick(x, y);
      canvas.style.cursor = hovered ? "pointer" : "default";
    };

    const onDown = (e: MouseEvent) => {
      const { x, y } = localPos(e);
      const hit = pick(x, y);
      downX = x;
      downY = y;
      moved = false;
      if (hit) {
        dragged = hit;
        hovered = hit;
        canvas.style.cursor = "grabbing";
      }
    };

    const onUp = () => {
      if (dragged && !moved) {
        window.location.href = noteUrl(dragged.slug);
      }
      dragged = null;
      canvas.style.cursor = "default";
    };

    const onLeave = () => {
      hovered = null;
      if (!dragged) canvas.style.cursor = "default";
    };

    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);
    canvas.addEventListener("mouseleave", onLeave);

    const ro = new ResizeObserver(() => {
      size();
      alpha = Math.max(alpha, 0.3);
    });
    ro.observe(wrap);

    let raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("mq-theme-change", refreshCss);
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
      canvas.removeEventListener("mouseleave", onLeave);
    };
  }, [nodes]);

  return (
    <div
      ref={wrapRef}
      className="relative h-[70vh] min-h-[420px] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-soft)]"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 text-xs text-[var(--fg-muted)]">
        {nodes.length} nodes · drag to rearrange · click a node to open it
      </p>
    </div>
  );
}
