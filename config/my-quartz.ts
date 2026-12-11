/**
 * my-quartz configuration.
 * Edit this file, then re-run `my-quartz sync` (or keep `my-quartz watch` running).
 */
const config = {
  /** Path to the Obsidian vault. */
  vault: "/Users/roberttalberg/Documents/Test items/Test vualt",
  /** Where the generated website is written. */
  output: "./dist",
  site: {
    title: "My Notes",
    description: "My Notes — a notes website",
    /** Public URL of the hosted site (used in RSS + sitemap). */
    // url: "https://notes.example.com",
  },
  sync: {
    /** Debounce for watch mode, in milliseconds. */
    debounce: 2000,
  },
  /** Extra glob patterns (relative to the vault) to exclude.
   *  .obsidian, .trash, .git and friends are always excluded. */
  exclude: [],
  features: {
    search: true,
    graph: true,
    backlinks: true,
    tags: true,
    darkMode: true,
  },
};

export default config;
