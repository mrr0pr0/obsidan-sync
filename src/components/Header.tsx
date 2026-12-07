"use client";

import { useEffect, useState } from "react";
import type { FeatureFlags } from "@/engine/types";

interface Props {
  title: string;
  features: Required<FeatureFlags>;
  onMenu: () => void;
  onSearch: () => void;
}

function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("mq-theme", next ? "dark" : "light");
    } catch {
      /* private mode */
    }
    setDark(next);
    // Let the client-side mermaid runtime re-render with the new palette.
    window.dispatchEvent(new Event("mq-theme-change"));
  };

  return (
    <button
      className="icon-btn"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
    >
      {dark ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}

export default function Header({ title, features, onMenu, onSearch }: Props) {
  return (
    <header className="header-bg sticky top-0 z-40 border-b border-[var(--border)]">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4">
        <button
          className="icon-btn lg:hidden"
          onClick={onMenu}
          aria-label="Open menu"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <a
          href="/"
          className="truncate text-[15px] font-semibold tracking-tight text-[var(--fg)]"
        >
          {title}
        </a>
        <div className="ml-auto flex items-center gap-1">
          {features.graph && (
            <a
              className="icon-btn"
              href="/graph/"
              aria-label="Graph view"
              title="Graph view"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="5" cy="6" r="2.2" />
                <circle cx="19" cy="5" r="2.2" />
                <circle cx="12" cy="18" r="2.2" />
                <circle cx="5" cy="16" r="2.2" />
                <path d="M6.8 7.2l13-1.4M6 7.8l5.4 8.4M17.6 6.6l-4.4 9.6M6.8 15.6l3.6 1.6" />
              </svg>
            </a>
          )}
          {features.search && (
            <button
              className="hidden h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-soft)] px-3 text-sm text-[var(--fg-muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--fg)] sm:flex"
              onClick={onSearch}
              aria-label="Search"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <span>Search</span>
              <kbd className="hidden md:inline">⌘K</kbd>
            </button>
          )}
          {features.search && (
            <button
              className="icon-btn sm:hidden"
              onClick={onSearch}
              aria-label="Search"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
            </button>
          )}
          {features.darkMode && <ThemeToggle />}
        </div>
      </div>
    </header>
  );
}
