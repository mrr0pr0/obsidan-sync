---
title: Home
aliases: [Welcome, Start Here]
tags: [meta]
pinned: true
---

# Home

Welcome to **my-quartz** — a tiny engine that turns an Obsidian vault into a static website with a single command.

## How it works

```mermaid
flowchart LR
  Vault["Obsidian vault"] --> Scan["scan & diff"]
  Scan --> Render["remark → HTML"]
  Render --> Site["Next.js static export"]
  Site --> Search["Pagefind search"]
```

## Start here

- [[Projects/Atlas|Atlas]] — the project board
- [[Journal/2026-12-01]] and [[Journal/2026-12-02]] — journal entries
- [[Reference/Glossary|Glossary]] — definitions

> [!tip]
> Press **Ctrl/⌘ + K** to search the whole vault, and open the *graph view* from the header to see how notes link together.

> [!warning]+ Things you should know
> This callout starts **collapsed** — click it to expand. Obsidian callouts (all types, plus foldable variants) are rendered on the site.

A few inline tags for the tag pages: #meta #demo #pixelart

## A little pixel art

![[pixel-art.png]]

There is also a plain-text attachment: [[notes.txt]].

```ts
const greeting = (name: string) => `Hello, ${name}!`;
console.log(greeting("quartz"));
```

This is a link to a note that does not exist yet: [[Missing Note]]