import RootLayout from "@/layouts/RootLayout";
import { content, sidebarData } from "@/content/content";

export default function NotFound() {
  return (
    <RootLayout
      features={content.features}
      title={content.site.title}
      sidebar={sidebarData()}
    >
      <div className="py-16 text-center">
        <p className="text-6xl font-bold text-[var(--accent)]">404</p>
        <h1 className="mt-4 text-2xl font-semibold text-[var(--fg)]">
          This page doesn&apos;t exist
        </h1>
        <p className="mt-2 text-sm text-[var(--fg-muted)]">
          The note may have been removed from the vault, or the link is
          broken.
        </p>
        <a
          href="/"
          className="mt-6 inline-block rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          Back home
        </a>
      </div>
    </RootLayout>
  );
}
