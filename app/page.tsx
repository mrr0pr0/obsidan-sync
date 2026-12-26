import Link from "next/link";
import RootLayout from "@/layouts/RootLayout";
import NoteCard from "@/components/NoteCard";
import TagChip from "@/components/TagChip";
import { content, isEmptyVault, sidebarData } from "@/content/content";
import { formatNumber } from "@/lib/format";

export default function HomePage() {
  const features = content.features;
  const pinned = content.notes.filter((n) => n.pinned);
  const recent = content.notes.filter((n) => !n.pinned).slice(0, 8);
  const totalWords = content.notes.reduce((sum, n) => sum + n.wordCount, 0);

  return (
    <RootLayout
      features={features}
      title={content.site.title}
      sidebar={sidebarData()}
    >
      <section className="mb-10">
        <h1 className="text-3xl font-bold tracking-tight text-[var(--fg)] sm:text-4xl">
          {content.site.title}
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] text-[var(--fg-muted)]">
          {content.site.description}
        </p>
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div className="flex items-baseline gap-2">
            <dt className="text-[var(--fg-muted)]">Notes</dt>
            <dd className="text-lg font-semibold text-[var(--fg)]">
              {formatNumber(content.noteCount)}
            </dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-[var(--fg-muted)]">Tags</dt>
            <dd className="text-lg font-semibold text-[var(--fg)]">
              {formatNumber(content.tags.length)}
            </dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-[var(--fg-muted)]">Words</dt>
            <dd className="text-lg font-semibold text-[var(--fg)]">
              {formatNumber(totalWords)}
            </dd>
          </div>
          {content.canvases.length > 0 && (
            <div className="flex items-baseline gap-2">
              <dt className="text-[var(--fg-muted)]">Canvases</dt>
              <dd className="text-lg font-semibold text-[var(--fg)]">
                {formatNumber(content.canvases.length)}
              </dd>
            </div>
          )}
        </dl>
      </section>

      {isEmptyVault() ? (
        <div className="card mx-auto max-w-md p-10 text-center">
          <p className="text-4xl">ERROR</p>
          <h2 className="mt-3 text-lg font-semibold text-[var(--fg)]">
            Nothing to show yet
          </h2>
          <p className="mt-2 text-sm text-[var(--fg-muted)]">
            Run <code className="font-mono">npx ob-host sync</code> to publish
            your vault.
          </p>
        </div>
      ) : (
        <>
          {pinned.length > 0 && (
            <section className="mb-10">
              <h2 className="mb-4 text-xl font-semibold text-[var(--fg)]">
                Pinned
              </h2>
              <div className="grid gap-4 sm:grid-cols-2" data-pagefind-body="">
                {pinned.map((n) => (
                  <NoteCard key={n.slug} note={n} />
                ))}
              </div>
            </section>
          )}

          <section className="mb-10">
            <h2 className="mb-4 text-xl font-semibold text-[var(--fg)]">
              Recent notes
            </h2>
            <div className="grid gap-4 sm:grid-cols-2" data-pagefind-body="">
              {recent.map((n) => (
                <NoteCard key={n.slug} note={n} />
              ))}
            </div>
          </section>

          {features.tags && content.tags.length > 0 && (
            <section className="mb-10">
              <h2 className="mb-4 text-xl font-semibold text-[var(--fg)]">
                Tags
              </h2>
              <div className="flex flex-wrap gap-2">
                {content.tags.slice(0, 25).map((t) => (
                  <TagChip key={t.tag} tag={t.label} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {features.graph && (
        <p className="text-sm text-[var(--fg-muted)]">
          <Link href="/graph/" className="text-[var(--accent)] hover:underline">
            Open the graph view
          </Link>{" "}
          to see how your notes connect.
        </p>
      )}
      {content.canvases.length > 0 && (
        <p className="mt-3 text-sm text-[var(--fg-muted)]">
          <Link href="/canvases/" className="text-[var(--accent)] hover:underline">
            Browse Obsidian canvases
          </Link>
        </p>
      )}
    </RootLayout>
  );
}
