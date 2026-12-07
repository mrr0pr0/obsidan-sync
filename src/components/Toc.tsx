import type { TocItem } from "@/engine/types";

export default function Toc({ items }: { items: TocItem[] }) {
  if (items.length === 0) return null;
  return (
    <div className="card p-4">
      <h2 className="mb-2 text-xs font-semibold tracking-wider text-[var(--fg-muted)] uppercase">
        On this page
      </h2>
      <ul className="space-y-1 text-sm">
        {items.map((item) => (
          <li
            key={item.id}
            style={{ paddingLeft: (item.level - 1) * 0.85 }}
          >
            <a
              href={`#${item.id}`}
              className="text-[var(--fg-muted)] hover:text-[var(--accent)]"
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
