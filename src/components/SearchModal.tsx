"use client";

import { useEffect, useRef } from "react";

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Full-screen search powered by Pagefind.
 *
 * The `<div pagefind-ui>` must exist in the DOM when pagefind-ui.js
 * (deferred in the root layout) initializes, so the modal is always
 * rendered — hidden with a class instead of unmounted.
 */
export default function SearchModal({ open, onClose }: Props) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      const input = panelRef.current?.querySelector("input");
      if (input instanceof HTMLInputElement) input.focus();
    }, 30);
    return () => window.clearTimeout(t);
  }, [open]);

  return (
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
        <div pagefind-ui="" className="pagefind-ui" />
        <p className="mt-2 text-center text-[11px] text-[var(--fg-muted)]">
          Full-text search by Pagefind · <kbd>Esc</kbd> to close
        </p>
      </div>
    </div>
  );
}
