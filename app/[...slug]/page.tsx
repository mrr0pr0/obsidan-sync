import { notFound } from "next/navigation";
import type { Metadata } from "next";
import RootLayout from "@/layouts/RootLayout";
import Breadcrumbs from "@/components/Breadcrumbs";
import Toc from "@/components/Toc";
import Backlinks from "@/components/Backlinks";
import TagChip from "@/components/TagChip";
import NoteCard from "@/components/NoteCard";
import GraphView from "@/components/GraphView";
import {
  bySlug,
  content,
  sidebarData,
  tagBySlugPath,
} from "@/content/content";
import type { PublishedNote, TagInfo } from "@/engine/types";
import { noteUrl, tagSlug } from "@/engine/urls";
import { formatDate, formatNumber } from "@/lib/format";

interface Props {
  params: Promise<{ slug?: string[] }>;
}

type Route =
  | { kind: "note"; note: PublishedNote }
  | { kind: "tag"; info: TagInfo }
  | { kind: "graph" }
  | null;

function decodeRouteSegments(segs: string[]): string[] | null {
  try {
    return segs.map(decodeURIComponent);
  } catch (error) {
    if (error instanceof URIError) return null;
    throw error;
  }
}

/**
 * Resolve decoded URL segments to a page.
 *
 * Precedence: /tags/<slug>/ → tag pages; a bare /graph/ → graph view (a note
 * literally named "graph" would be shadowed, so it is skipped in
 * generateStaticParams instead); everything else is a note slug.
 */
function resolveRoute(segs: string[]): Route {
  if (segs.length === 0) return null;
  if (segs[0] === "tags") {
    if (segs.length !== 2) return null;
    const info = tagBySlugPath(segs[1]);
    if (info) return { kind: "tag", info };
    // No such tag — fall through and try a note under a "tags" folder.
  } else if (segs.length === 1 && segs[0] === "graph") {
    if (content.features.graph) return { kind: "graph" };
  }
  const slug = segs.join("/");
  const note = bySlug.get(slug);
  if (note) return { kind: "note", note };

  const decodedSegments = decodeRouteSegments(segs);
  if (!decodedSegments) return null;
  const decodedNote = bySlug.get(decodedSegments.join("/"));
  return decodedNote ? { kind: "note", note: decodedNote } : null;
}

export function generateStaticParams(): { slug: string[] }[] {
  const params: { slug: string[] }[] = [];
  for (const n of content.notes) {
    // A note named exactly "graph" would collide with the graph page.
    if (content.features.graph && n.slug === "graph") continue;
    params.push({ slug: n.slug.split("/") });
  }
  if (content.features.tags) {
    for (const t of content.tags) {
      params.push({ slug: ["tags", tagSlug(t.tag)] });
    }
  }
  if (content.features.graph) {
    params.push({ slug: ["graph"] });
  }
  return params;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const route = resolveRoute(slug ?? []);
  if (!route) return {};
  if (route.kind === "note") {
    return {
      title: route.note.title,
      description: route.note.description,
      alternates: { canonical: noteUrl(route.note.slug) },
    };
  }
  if (route.kind === "tag") {
    const t = route.info;
    return {
      title: `#${t.label}`,
      description: `${t.count} note${t.count === 1 ? "" : "s"} tagged #${t.label}`,
    };
  }
  return { title: "Graph" };
}

export default async function CatchAllPage({ params }: Props) {
  const { slug } = await params;
  const route = resolveRoute(slug ?? []);
  if (!route) notFound();

  if (route.kind === "note") return <NoteView note={route.note} />;
  if (route.kind === "tag") return <TagView tag={route.info} />;
  return <GraphPage />;
}

function NoteView({ note }: { note: PublishedNote }) {
  const segs = note.slug.split("/");
  const crumbs = segs.slice(0, -1).map((part, i) => ({
    label: part,
    href: "/" + segs.slice(0, i + 1).map(encodeURIComponent).join("/") + "/",
  }));

  return (
    <RootLayout
      features={content.features}
      title={content.site.title}
      sidebar={sidebarData()}
    >
      <Breadcrumbs items={crumbs} />
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-[var(--fg)]">
          {note.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--fg-muted)]">
          <time dateTime={note.modifiedAt}>{formatDate(note.modifiedAt)}</time>
          <span aria-hidden>·</span>
          <span>{note.readingTime} min read</span>
          <span aria-hidden>·</span>
          <span>{formatNumber(note.wordCount)} words</span>
        </div>
        {content.features.tags && note.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {note.tags.map((t) => (
              <TagChip key={t} tag={t} />
            ))}
          </div>
        )}
      </header>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_230px] lg:gap-8">
        <article
          className="prose min-w-0"
          data-pagefind-body=""
          dangerouslySetInnerHTML={{ __html: note.html }}
        />
        {note.toc.length > 0 && (
          <aside className="mt-8 lg:mt-0">
            <Toc items={note.toc} />
          </aside>
        )}
      </div>
      {content.features.backlinks && <Backlinks slugs={note.backlinks} />}
    </RootLayout>
  );
}

function TagView({ tag }: { tag: TagInfo }) {
  const notes = tag.notes
    .map((slug) => bySlug.get(slug))
    .filter((n): n is PublishedNote => Boolean(n));

  return (
    <RootLayout
      features={content.features}
      title={content.site.title}
      sidebar={sidebarData()}
    >
      <Breadcrumbs items={[{ label: `#${tag.label}` }]} />
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-[var(--fg)]">
          <span className="text-[var(--accent)]">#</span>
          {tag.label}
        </h1>
        <p className="mt-2 text-sm text-[var(--fg-muted)]">
          {tag.count} note{tag.count === 1 ? "" : "s"} with this tag
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2" data-pagefind-body="">
        {notes.map((n) => (
          <NoteCard key={n.slug} note={n} />
        ))}
      </div>
    </RootLayout>
  );
}

function GraphPage() {
  return (
    <RootLayout
      features={content.features}
      title={content.site.title}
      sidebar={sidebarData()}
    >
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-[var(--fg)]">
          Graph view
        </h1>
        <p className="mt-2 text-sm text-[var(--fg-muted)]">
          {content.noteCount} notes, linked by wikilinks
        </p>
      </header>
      <GraphView
        nodes={content.notes.map((n) => ({
          slug: n.slug,
          title: n.title,
          links: n.links,
          pinned: n.pinned,
        }))}
      />
    </RootLayout>
  );
}
