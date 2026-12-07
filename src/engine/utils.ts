/** Vault-relative path of a note, without its extension. */
export function slugOf(relPath: string): string {
  return relPath.replace(/\.md(?:arkdown)?$/i, "").replace(/\\/g, "/");
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  return `${m}m ${Math.round(s % 60)}s`;
}

/** "12:34:56" style short timestamp for log lines. */
export function timestamp(): string {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}
