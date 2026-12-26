"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import type { CanvasListItem, FeatureFlags } from "@/engine/types";
import type { NoteListItem } from "@/content/content";
import type { TagInfo } from "@/engine/types";
import Header from "@/components/Header";
import Sidebar from "@/components/Sidebar";
import SearchModal from "@/components/SearchModal";

export interface SidebarData {
  notes: NoteListItem[];
  tags: TagInfo[];
  canvases: CanvasListItem[];
}

interface Props {
  children: ReactNode;
  features: Required<FeatureFlags>;
  title: string;
  sidebar: SidebarData;
}

/**
 * Client shell shared by every page: sticky header, sidebar (off-canvas on
 * mobile), keyboard-accessible search, and a small footer.
 */
export default function RootLayout({ children, features, title, sidebar }: Props) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const toggleSidebar = useCallback(() => {
    if (window.matchMedia("(min-width: 64rem)").matches) {
      setDesktopSidebarOpen((open) => !open);
    } else {
      setSidebarOpen(true);
    }
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        title={title}
        features={features}
        onMenu={toggleSidebar}
        onSearch={() => setSearchOpen(true)}
      />
      <div className="mx-auto flex w-full max-w-6xl flex-1">
        <Sidebar
          features={features}
          open={sidebarOpen}
          desktopOpen={desktopSidebarOpen}
          onNavigate={closeSidebar}
          data={sidebar}
        />
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-10">{children}</main>
      </div>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={closeSidebar}
          aria-hidden
        />
      )}
      {features.search && (
        <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      )}
      <footer className="border-t border-[var(--border)] py-6 text-center text-xs text-[var(--fg-muted)]">
        Built with <span className="font-semibold text-[var(--fg)]">my-quartz</span>
        {" · "}
        <a className="hover:text-[var(--fg)]" href="/rss.xml">
          RSS
        </a>
        {" · "}
        <a className="hover:text-[var(--fg)]" href="/sitemap.xml">
          Sitemap
        </a>
      </footer>
    </div>
  );
}
