"use client";

import Link from "next/link";
import type { CanvasListItem, FeatureFlags, TagInfo } from "@/engine/types";
import type { NoteListItem } from "@/content/content";
import { formatDate } from "@/lib/format";
import { canvasUrl, tagUrl } from "@/engine/urls";

interface Props {
  features: Required<FeatureFlags>;
  open: boolean;
  desktopOpen: boolean;
  onNavigate: () => void;
  data: { notes: NoteListItem[]; tags: TagInfo[]; canvases: CanvasListItem[] };
}

export default function Sidebar({ features, open, desktopOpen, onNavigate, data }: Props) {
  const pinned = data.notes.filter((n) => n.pinned);
  const recent = data.notes.slice(0, 8);

  return (
    <aside
      className={[
        "fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto border-r border-[var(--border)] bg-[var(--bg)] p-5 transition-transform duration-200",
        "lg:sticky lg:top-14 lg:z-auto lg:max-h-[calc(100vh-3.5rem)] lg:w-64 lg:shrink-0 lg:border-r-0 lg:bg-transparent lg:p-0",
        open ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        desktopOpen ? "" : "lg:hidden",
      ].join(" ")}
      aria-label="Site navigation"
    >
      <div className="mb-2 flex items-center justify-between lg:hidden">
        <span className="text-sm font-semibold text-[var(--fg)]">Browse</span>
        <button
          className="icon-btn"
          onClick={onNavigate}
          aria-label="Close menu"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <nav>
        <Link
          href="/"
          className="side-link"
          onClick={onNavigate}
        >
          Home
        </Link>

        {pinned.length > 0 && (
          <>
            <h2 className="side-heading">Pinned</h2>
            {pinned.map((n) => (
              <a key={n.slug} href={"/" + n.slug.split("/").map(encodeURIComponent).join("/") + "/"} className="side-link" onClick={onNavigate}>
                <span className="truncate">{n.title}</span>
              </a>
            ))}
          </>
        )}

        <h2 className="side-heading">Recent</h2>
        {recent.map((n) => (
          <a
            key={n.slug}
            href={"/" + n.slug.split("/").map(encodeURIComponent).join("/") + "/"}
            className="side-link"
            onClick={onNavigate}
          >
            <span className="truncate">{n.title}</span>
            <span className="side-link-sub">{formatDate(n.modifiedAt)}</span>
          </a>
        ))}

        {features.tags && data.tags.length > 0 && (
          <>
            <h2 className="side-heading">Tags</h2>
            <div className="flex flex-wrap gap-1.5 px-2 pb-2">
              {data.tags.map((t) => (
                <a
                  key={t.tag}
                  className="tag-chip"
                  href={tagUrl(t.tag)}
                  onClick={onNavigate}
                  title={`${t.count} note${t.count === 1 ? "" : "s"}`}
                >
                  #{t.label}
                </a>
              ))}
            </div>
          </>
        )}

        {features.graph && (
          <>
            <h2 className="side-heading">Explore</h2>
            <Link
              href="/graph/"
              className="side-link"
              onClick={onNavigate}
            >
              Graph view
            </Link>
          </>
        )}
        {data.canvases.length > 0 && (
          <>
            <h2 className="side-heading">Canvases</h2>
            <Link href="/canvases/" className="side-link" onClick={onNavigate}>
              Browse canvases
              <span className="side-link-sub">{data.canvases.length} total</span>
            </Link>
            {data.canvases.slice(0, 8).map((canvas) => (
              <Link
                key={canvas.slug}
                href={canvasUrl(canvas.slug)}
                className="side-link"
                onClick={onNavigate}
              >
                <span className="truncate">{canvas.title}</span>
              </Link>
            ))}
          </>
        )}
      </nav>
    </aside>
  );
}
