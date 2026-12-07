/** Format an ISO date as "Dec 4, 2026". Falls back to the raw string. */
export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Format a big number with thousands separators. */
export function formatNumber(n: number): string {
  return n.toLocaleString("en-US");
}
