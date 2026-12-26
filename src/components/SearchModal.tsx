"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Script from "next/script";

declare global {
  interface Window {
    PagefindUI?: new (options: { element: HTMLElement }) => unknown;
  }
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function SearchModal({ open, onClose }: Props) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);
  const [scriptReady, setScriptReady] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const initializeSearch = useCallback(() => {
    if (initializedRef.current) return;
    const PagefindUI = window.PagefindUI;
    if (!PagefindUI || !searchRef.current) {
      console.error("Pagefind UI loaded without its constructor or search container.");
      setLoadError(true);
      return;
    }

    new PagefindUI({ element: searchRef.current });
    initializedRef.current = true;
    setScriptReady(true);
  }, []);

  useEffect(() => {
    if (!open || !scriptReady) return;
    const t = window.setTimeout(() => {
      const input = panelRef.current?.querySelector("input");
      if (input instanceof HTMLInputElement) input.focus();
    }, 30);
    return () => window.clearTimeout(t);
  }, [open, scriptReady]);

  return (
    <>
      <Script
        src="/pagefind/pagefind-ui.js"
        strategy="afterInteractive"
        onReady={initializeSearch}
        onError={(error) => {
          console.error("Failed to load the Pagefind UI bundle.", error);
          setLoadError(true);
        }}
      />
      <div className={open ? "fixed inset-0 z-50" : "hidden"} aria-hidden={!open}>
        <div
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          onClick={onClose}
          aria-hidden
        />
        <div
          ref={panelRef}
          className="absolute left-1/2 top-16 w-[min(640px,92vw)] -translate-x-1/2 rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-4 shadow-2xl"
        >
          <div ref={searchRef} className="pagefind-ui" />
          {loadError && (
            <p role="alert" className="text-center text-sm text-[var(--fg-muted)]">
              Search could not be loaded. Run <code>bun run ob-host:sync</code> and reload.
            </p>
          )}
          <p className="mt-2 text-center text-[11px] text-[var(--fg-muted)]">
            Full-text search by Pagefind · <kbd>Esc</kbd> to close
          </p>
        </div>
      </div>
    </>
  );
}
