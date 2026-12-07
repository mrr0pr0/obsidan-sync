export interface Crumb {
  label: string;
  href?: string;
}

export default function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length === 0) return null;
  return (
    <nav
      aria-label="Breadcrumb"
      className="mb-4 flex flex-wrap items-center gap-1 text-sm text-[var(--fg-muted)]"
    >
      <a href="/" className="hover:text-[var(--fg)]">
        Home
      </a>
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1">
          <span aria-hidden>/</span>
          {item.href ? (
            <a href={item.href} className="hover:text-[var(--fg)]">
              {item.label}
            </a>
          ) : (
            <span className="text-[var(--fg)]">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
