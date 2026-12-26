import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { SyncSummary } from "../engine/types";

interface SyncHistoryBase {
  at: string;
  success: true | false;
  durationMs?: number;
  built?: boolean;
  notes?: number;
  canvases?: number;
  added?: number;
  updated?: number;
  removed?: number;
  error?: string;
}

export type SyncHistoryEntry =
  | (SyncHistoryBase & {
      success: true;
      durationMs: number;
      built: boolean;
      notes: number;
      canvases: number;
      added: number;
      updated: number;
      removed: number;
    })
  | (SyncHistoryBase & {
      success: false;
      error: string;
    });

export interface RecentSync {
  at: string;
  success: boolean;
  fromExistingBuild: boolean;
  error?: string;
}

const HISTORY_LIMIT = 50;

export function loadSyncHistory(stateDir: string): SyncHistoryEntry[] {
  const file = path.join(stateDir, "cli-history.json");
  if (!existsSync(file)) return [];

  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read sync history at ${file}: ${reason}`);
  }

  if (!Array.isArray(raw) || !raw.every(isHistoryEntry)) {
    throw new Error(`Sync history at ${file} has an unexpected format. Remove that history file and sync again.`);
  }
  return raw;
}

export function loadMostRecentSync(stateDir: string): RecentSync | null {
  const latest = loadSyncHistory(stateDir).at(-1);
  if (latest) {
    return {
      at: latest.at,
      success: latest.success,
      fromExistingBuild: false,
      ...(latest.success ? {} : { error: latest.error }),
    };
  }

  const markerPath = path.join(stateDir, "build-marker.json");
  if (!existsSync(markerPath)) return null;
  try {
    const raw: unknown = JSON.parse(readFileSync(markerPath, "utf8"));
    if (typeof raw !== "object" || raw === null || typeof (raw as Record<string, unknown>).at !== "string") {
      throw new Error("unexpected format");
    }
    const at = (raw as { at: string }).at;
    if (!Number.isFinite(Date.parse(at))) throw new Error("invalid timestamp");
    return { at, success: true, fromExistingBuild: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not read the last build time at ${markerPath}: ${reason}`);
  }
}

export function recordSyncHistory(
  stateDir: string,
  summary: SyncSummary,
  built: boolean
): SyncHistoryEntry {
  const history = loadSyncHistory(stateDir);
  const entry: SyncHistoryEntry = {
    at: new Date().toISOString(),
    success: true,
    durationMs: summary.durationMs,
    built,
    notes: summary.totalNotes,
    canvases: summary.totalCanvases,
    added: summary.newNotes.length + summary.newCanvases.length,
    updated: summary.updatedNotes.length + summary.updatedCanvases.length,
    removed: summary.removedNotes.length + summary.removedCanvases.length,
  };
  saveHistory(stateDir, [...history, entry]);
  return entry;
}

export function recordSyncFailure(stateDir: string, error: unknown): void {
  const history = loadSyncHistory(stateDir);
  const entry: SyncHistoryEntry = {
    at: new Date().toISOString(),
    success: false,
    error: error instanceof Error ? error.message : String(error),
  };
  saveHistory(stateDir, [...history, entry]);
}

function saveHistory(stateDir: string, history: SyncHistoryEntry[]): void {
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(
    path.join(stateDir, "cli-history.json"),
    JSON.stringify(history.slice(-HISTORY_LIMIT), null, 2)
  );
}

function isHistoryEntry(value: unknown): value is SyncHistoryEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  if (
    typeof entry.at !== "string" ||
    !Number.isFinite(Date.parse(entry.at)) ||
    typeof entry.success !== "boolean"
  ) return false;
  if (!entry.success) return typeof entry.error === "string";
  return (
    Number.isFinite(entry.durationMs) &&
    typeof entry.built === "boolean" &&
    Number.isFinite(entry.notes) &&
    Number.isFinite(entry.canvases) &&
    Number.isFinite(entry.added) &&
    Number.isFinite(entry.updated) &&
    Number.isFinite(entry.removed)
  );
}
