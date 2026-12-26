# Ob-host

Turn an existing Obsidian vault into a static website — no vault modifications,
no build step to learn, one command per sync.

```
npx ob-host init        # point at your vault, create config/my-quartz.ts
npx ob-host sync        # (re)build the static site from the vault
npx ob-host watch       # re-sync automatically as the vault changes
npx ob-host wipe        # remove the config and generated site/build data
```

## Features

- **Incremental sync** — a manifest tracks what was published; only new,
  changed or deleted notes and canvases are re-processed. A content-addressed
  render cache skips conversion entirely for unchanged notes.
- **Obsidian-aware rendering** — wikilinks with aliases and heading anchors,
  image/attachment/note embeds, inline `#tags`, frontmatter (`title`,
  `aliases`, `pinned`, dates), callouts (incl. foldable), mermaid diagrams
  (client-side, theme-aware), syntax-highlighted code blocks, and relative
  Markdown links resolved against the vault. Obsidian `.canvas` files are
  published as navigable boards with text, file/image nodes and connections
  in a scrollable two-dimensional viewport; links to canvas files open their
  published boards.
- **Safe by default** — the vault stays at its original path and is never
  copied into the project or modified; files matching
  `.obsidian/**`, `.trash/**` and your own `exclude` globs are never copied;
  symlinks that escape the vault are refused; stale files are deleted *only*
  inside the output directory or the dedicated `public/my-quartz-assets/` and
  `public/pagefind/` staging directories; the output dir must not overlap the
  vault.
  `sync --dry-run` previews changes without writing anything.
- **Static site features** — responsive layout, dark/light theme with a
  no-flash init script, Pagefind full-text search (`⌘/Ctrl + K`), sidebar
  navigation, breadcrumbs, table of contents, backlinks, tag pages, recent
  notes, reading time, a note graph view, Obsidian canvas boards, RSS feed and
  sitemap.
- **Offline-safe build** — the site is a plain Next.js static export
  (`output: "export"`); only mermaid is loaded from a CDN, and only when a
  note actually contains a diagram.

## Quick start

```sh
bun install
# Registers the local `ob-host` executable for npx.

# Connect your Obsidian vault; it remains outside this project
npx ob-host init --vault ~/Obsidian --title "My Notes"
npx ob-host sync
```

The website is written to the configured output directory (`dist/` by
default). Serve it with any static host:

```sh
npx serve dist
# or: python3 -m http.server -d dist 8080
```

Search is powered by [Pagefind](https://pagefind.dev) and is generated during
`sync` — no backend required.

## Configuration

`npx ob-host init` writes `config/my-quartz.ts`:

```ts
import type { MyQuartzConfig } from "../src/engine/types";

const config: MyQuartzConfig = {
  vault: "~/Obsidian",      // path to the vault directory
  output: "./dist",         // where the site is written
  site: {
    title: "My Notes",
    description: "…",
    url: "https://example.com", // optional, used in RSS/sitemap
  },
  sync: { debounce: 2000 }, // watch-mode debounce (ms)
  exclude: ["excluded/**"], // extra globs never copied (dot:true)
  features: {               // all optional, default true
    search: true, graph: true, backlinks: true, tags: true, darkMode: true,
  },
};

export default config;
```

`config/my-quartz.json` is also supported. A leading `~/` is expanded to the
home directory.

## What gets generated

```
dist/                       # the static site (safe to delete and re-sync)
  index.html
  <note-path>/index.html
  canvases/<canvas-path>/index.html
  tags/<tag>/index.html
  graph/index.html
  my-quartz-assets/…        # referenced attachments
  pagefind/…                # Pagefind index + UI
  rss.xml
  sitemap.xml

public/my-quartz-assets/    # attachment staging for `bun dev`; managed by sync
public/pagefind/            # search assets for `bun dev`; managed by sync
src/content/content.json    # typed content island the site reads
.my-quartz/                 # manifest, render cache, build marker (never published)
```

`sync` is idempotent: it rebuilds only when the vault, the generated content
or the website source itself changed (a marker file remembers the last
successful build).

## Commands

Run `npx ob-host` in a terminal to open the interactive menu. Use the arrow
keys to choose an action, Enter to select it, Space to toggle website features,
and Escape to go back. The menu shows the connected vault and the last completed
synchronization. Existing command-line workflows and flags remain available.

| Command | Description |
| --- | --- |
| `init` | Guided setup for the vault, website name, description, output folder, and site features. Flags: `--vault`, `--title`, `--output`, `--description`, `--yes` (replace an existing config). |
| `sync` | Incremental conversion + site build with operation and file progress in interactive terminals. `--dry-run` previews only. |
| `watch` | Watches the vault with chokidar (symlinks not followed) and re-syncs after the configured debounce. |
| `status` | Show the connected vault, website output folder, and most recent successful sync. |
| `history` | Review recent completed synchronizations and recorded errors. |
| `wipe` | Confirms before removing project config and generated site/build data, including staged attachments and search assets; never deletes the external vault or other public assets. Stop `bun dev` first. Use `--yes` to skip confirmation. |

## Project layout

```
bin/ob-host.js          CLI entry (spawns tsx, no separate build step)
src/cli/                commands: init, sync, watch
src/obsidian/           vault scanning, canvas parsing, wikilink/asset resolution, plugins
src/engine/             config, conversion, content assembly, feeds, URLs
src/sync/               manifest diffing, asset copy/removal, next build, pagefind
src/content/            generated content.json + typed loader for the site
src/components/         website components (header, search, sidebar, graph, …)
src/layouts/            shared client layout
src/styles/             Tailwind 4 design system + component CSS
config/                 your configuration
```

## Notes & limitations

- A note literally named `graph.md` is unreachable when the graph feature is
  on (it is shadowed by `/graph/`); it is skipped in the build in that case.
- Mermaid diagrams render in the browser via the jsDelivr CDN; pages without
  diagrams ship no mermaid code at all.
- The render cache in `.my-quartz/cache/` is safe to delete; it will be
  rebuilt on the next sync.
