import type { PublishedNote } from "@/engine/types";
import { noteUrl } from "@/engine/urls";
import { formatDate, formatNumber } from "@/lib/format";
import TagChip from "./TagChip";

export default function NoteCard({ note }: { note: PublishedNote }) {
  return (
    <a
      href={noteUrl(note.slug)}
      className="card group block p-5 transition-colors hover:border-[var(--accent)]"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--fg-muted)]">
        <time dateTime={note.modifiedAt}>{formatDate(note.modifiedAt)}</time>
        <span aria-hidden>·</span>
        <span>{note.readingTime} min read</span>
        <span aria-hidden>·</span>
        <span>{formatNumber(note.wordCount)} words</span>
        {note.pinned && (
          <span className="text-[var(--accent)]">★ pinned</span>
        )}
      </div>
      <h3 className="mt-2 font-semibold text-[var(--fg)] group-hover:text-[var(--accent)]">
        {note.title}
      </h3>
      {note.description && (
        <p className="mt-1 line-clamp-2 text-sm text-[var(--fg-muted)]">
          {note.description}
        </p>
      )}
      {note.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {note.tags.slice(0, 5).map((t) => (
            <TagChip key={t} tag={t} />
          ))}
        </div>
      )}
    </a>
  );
}
