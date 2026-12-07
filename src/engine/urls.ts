/**
 * Central URL helpers so the engine and the website agree on routes.
 *
 *   /                    home
 *   /<note path>/        a note (vault-relative path without .md)
 *   /tags/<tag>/         tag page
 *   /graph/              graph view
 */

export function noteUrl(slug: string): string {
  return "/" + slug.split("/").map(encodeURIComponent).join("/") + "/";
}

export function tagUrl(tag: string): string {
  return "/tags/" + tagSlug(tag) + "/";
}

export function tagSlug(tag: string): string {
  return tag
    .toLowerCase()
    .split("/")
    .map((seg) => encodeURIComponent(seg).replace(/%20/g, "-"))
    .join("-");
}

export const GRAPH_URL = "/graph/";

/** Parse a website pathname (without query) into a route descriptor. */
export type Route =
  | { kind: "home" }
  | { kind: "note"; slug: string }
  | { kind: "tag"; tag: string }
  | { kind: "graph" }
  | { kind: "not-found" };

export function parseRoute(pathname: string): Route {
  const clean = pathname.replace(/^\/+|\/+$/g, "");
  if (clean === "") return { kind: "home" };
  if (clean === "graph") return { kind: "graph" };
  if (clean.startsWith("tags/")) {
    const rest = decodeURIComponent(clean.slice("tags/".length));
    if (rest && !rest.includes("/")) {
      // Re-canonicalize: stored tags are lower-cased with "-" for nesting.
      const candidate = rest.toLowerCase();
      return { kind: "tag", tag: candidate };
    }
    return { kind: "not-found" };
  }
  try {
    const slug = decodeURIComponent(clean);
    if (slug.includes("\0") || slug.startsWith("..")) return { kind: "not-found" };
    return { kind: "note", slug: slug.replace(/\.md$/i, "") };
  } catch {
    return { kind: "not-found" };
  }
}
