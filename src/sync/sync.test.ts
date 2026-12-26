import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { ResolvedConfig } from "../engine/types";
import { runSync } from "./sync";

test("reports real note and canvas file progress during a dry run", async () => {
  const rootDir = mkdtempSync(path.join(os.tmpdir(), "ob-host-sync-progress-"));
  const vaultDir = path.join(rootDir, "vault");
  mkdirSync(vaultDir);
  writeFileSync(path.join(vaultDir, "note.md"), "# A note");
  writeFileSync(path.join(vaultDir, "board.canvas"), JSON.stringify({ nodes: [], edges: [] }));
  const config: ResolvedConfig = {
    rootDir,
    vaultDir,
    vaultRealDir: vaultDir,
    outputDir: path.join(rootDir, "dist"),
    stateDir: path.join(rootDir, ".my-quartz"),
    cacheDir: path.join(rootDir, ".my-quartz", "cache"),
    configPath: path.join(rootDir, "config", "my-quartz.ts"),
    site: { title: "Test notes" },
    sync: { debounce: 2000 },
    exclude: [],
    features: { search: true, graph: true, backlinks: true, tags: true, darkMode: true },
  };
  const files: Array<{ kind: string; file: string; index: number; total: number }> = [];

  try {
    const { summary } = await runSync(config, {
      dryRun: true,
      onFile: (kind, file, index, total) => files.push({ kind, file, index, total }),
    });
    assert.deepEqual(files, [
      { kind: "note", file: "note.md", index: 1, total: 1 },
      { kind: "canvas", file: "board.canvas", index: 1, total: 1 },
    ]);
    assert.equal(summary.totalNotes, 1);
    assert.equal(summary.totalCanvases, 1);
    assert.equal(summary.dryRun, true);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});
