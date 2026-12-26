import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { SyncSummary } from "../engine/types";
import { loadMostRecentSync, loadSyncHistory, recordSyncFailure, recordSyncHistory } from "./history";

const summary: SyncSummary = {
  connected: true,
  newNotes: ["new.md"],
  updatedNotes: ["changed.md"],
  removedNotes: ["gone.md"],
  newCanvases: [],
  updatedCanvases: [],
  removedCanvases: [],
  updatedAssets: [],
  removedAssets: [],
  skippedUnsafe: [],
  totalNotes: 2,
  totalCanvases: 0,
  dryRun: false,
  durationMs: 250,
};

test("records successful sync summaries and retains only the latest entries", () => {
  const stateDir = mkdtempSync(path.join(os.tmpdir(), "ob-host-history-"));
  try {
    for (let i = 0; i < 51; i++) recordSyncHistory(stateDir, summary, i % 2 === 0);

    const history = loadSyncHistory(stateDir);
    assert.equal(history.length, 50);
    assert.equal(history[0].built, false);
    assert.deepEqual(
      { notes: history[0].notes, added: history[0].added, updated: history[0].updated, removed: history[0].removed },
      { notes: 2, added: 1, updated: 1, removed: 1 }
    );
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
});

test("reports malformed history rather than silently hiding it", () => {
  const stateDir = mkdtempSync(path.join(os.tmpdir(), "ob-host-history-"));
  try {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(path.join(stateDir, "cli-history.json"), "not json");
    assert.throws(() => loadSyncHistory(stateDir), /Could not read sync history/);
    writeFileSync(path.join(stateDir, "cli-history.json"), JSON.stringify([{ at: "today" }]));
    assert.throws(() => loadSyncHistory(stateDir), /unexpected format/);
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
});

test("uses an existing successful build marker before the CLI has recorded history", () => {
  const stateDir = mkdtempSync(path.join(os.tmpdir(), "ob-host-history-"));
  try {
    const at = "2026-12-26T20:00:00.000Z";
    writeFileSync(path.join(stateDir, "build-marker.json"), JSON.stringify({ at }));
    assert.deepEqual(loadMostRecentSync(stateDir), { at, success: true, fromExistingBuild: true });
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
});

test("records failed attempts without inventing file counts", () => {
  const stateDir = mkdtempSync(path.join(os.tmpdir(), "ob-host-history-"));
  try {
    recordSyncFailure(stateDir, new Error("Vault is unavailable"));
    const history = loadSyncHistory(stateDir);
    assert.equal(history[0].success, false);
    assert.equal(history[0].error, "Vault is unavailable");
    assert.equal("notes" in history[0], false);
    assert.deepEqual(loadMostRecentSync(stateDir), {
      at: history[0].at,
      success: false,
      fromExistingBuild: false,
      error: "Vault is unavailable",
    });
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
});
