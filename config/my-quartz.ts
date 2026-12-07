import type { MyQuartzConfig } from "../src/engine/types";

/**
 * Default configuration: publishes the bundled sample vault.
 *
 * Point `vault` at your own Obsidian vault to publish it instead, e.g.
 *
 *   const config: MyQuartzConfig = { vault: "~/Obsidian", ... };
 */
const config: MyQuartzConfig = {
  vault: "samples/vault",
  output: "./dist",
  site: {
    title: "my-quartz demo",
    description:
      "An Obsidian vault published as a static website with my-quartz.",
  },
  sync: {
    debounce: 2000,
  },
  exclude: ["excluded/**"],
  features: {
    search: true,
    graph: true,
    backlinks: true,
    tags: true,
    darkMode: true,
  },
};

export default config;
