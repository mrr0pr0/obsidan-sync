import { bySlug } from "@/content/content";
import { noteUrl } from "@/engine/urls";

export default function Backlinks({ slugs }: { slugs: string[] }) {
  if (slugs.length === 0) return null;
  return (
    <section className="mt-10 border-t border-[var(--border)] pt-6">
      <h2 className="mb-3 text-lg font-semibold text-[var(--fg)]">
        Backlinks
      </h2>
      <ul className="space-y-3">
        {slugs.map((slug) => {
          const note = bySlug.get(slug);
          if (!note) return null;
          return (
            <li key={slug}>
              <a
                href={noteUrl(slug)}
                className="font-medium text-[var(--accent)] hover:underline"
              >
                {note.title}
              </a>
              {note.description && (
                <span className="block text-sm text-[var(--fg-muted)]">
                  {note.description}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
