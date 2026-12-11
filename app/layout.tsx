import type { Metadata } from "next";
import Script from "next/script";
import "@/styles/globals.css";
import { content } from "@/content/content";

/**
 * Runs before first paint so the saved (or system) theme applies without a
 * flash. Only shipped when dark mode is enabled.
 */
const themeInit = `(function(){try{var s=localStorage.getItem('mq-theme');var d=s? s==='dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;if(d){document.documentElement.classList.add('dark');}}catch(e){}})();`;

/**
 * Client-side mermaid runtime, loaded from a CDN only when at least one
 * note contains a diagram. Re-renders on theme toggles.
 */
const mermaidInit = `
import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";
function applyTheme(){
  var dark = document.documentElement.classList.contains("dark");
  mermaid.initialize({ startOnLoad: false, theme: dark ? "dark" : "default" });
  mermaid.run({ nodes: document.querySelectorAll(".mermaid") });
}
applyTheme();
window.addEventListener("mq-theme-change", applyTheme);
`;

export const metadata: Metadata = {
  metadataBase: content.site.url ? new URL(content.site.url) : undefined,
  title: {
    default: content.site.title,
    template: `%s · ${content.site.title}`,
  },
  description:
    content.site.description ??
    `${content.site.title} — a notes website built with my-quartz`,
  openGraph: {
    title: content.site.title,
    description:
      content.site.description ??
      `${content.site.title} — a notes website built with my-quartz`,
    type: "website",
  },
  alternates: {
    types: { "application/rss+xml": "/rss.xml" },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const features = content.features;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {features.search && (
          <link rel="stylesheet" href="/pagefind/pagefind-ui.css" />
        )}
      </head>
      <body className="flex min-h-screen flex-col">
        {features.darkMode && (
          <Script id="theme-init" strategy="beforeInteractive">
            {themeInit}
          </Script>
        )}
        {features.search && (
          <Script src="/pagefind/pagefind-ui.js" strategy="afterInteractive" />
        )}
        {content.hasMermaid && (
          <Script id="mermaid-init" type="module" strategy="afterInteractive">
            {mermaidInit}
          </Script>
        )}
        {children}
      </body>
    </html>
  );
}
