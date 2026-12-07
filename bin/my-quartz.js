#!/usr/bin/env node
"use strict";

/**
 * my-quartz CLI entry point.
 *
 * Runs the TypeScript CLI source through tsx so the tool works straight
 * from a checkout (no build step required).
 */

const { spawn } = require("node:child_process");
const path = require("node:path");

const cliEntry = path.join(__dirname, "..", "src", "cli", "index.ts");

let tsx;
try {
  // "tsx/cli" is the package's exported subpath for the CLI entry.
  tsx = require.resolve("tsx/cli");
} catch {
  console.error(
    "Could not find the 'tsx' package. Run `bun install` (or `npm install`) first."
  );
  process.exit(1);
}

const child = spawn(
  process.execPath,
  [tsx, cliEntry, ...process.argv.slice(2)],
  { stdio: "inherit" }
);

child.on("error", (err) => {
  console.error(`Failed to start CLI: ${err.message}`);
  process.exit(1);
});

child.on("exit", (code) => {
  process.exit(code ?? 1);
});
