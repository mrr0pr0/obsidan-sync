import { lstatSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { Minimatch } from "minimatch";
import type { ResolvedConfig, VaultFile } from "../engine/types";
import { isAssetPath, isCanvasPath, isNotePath } from "../engine/config";

export interface VaultScan {
  files: VaultFile[];
  /** Vault-relative paths that were skipped because they point outside the vault. */
  unsafeSkipped: string[];
}

/**
 * Scan the vault read-only.
 *
 * Safety rules:
 *  - Symlinked directories are never followed.
 *  - Symlinked files must resolve back inside the vault or they are skipped.
 *  - Excluded globs (relative to the vault root) are never reported.
 *  - Hidden files/directories are skipped unless explicitly allowed.
 */
export function scanVault(config: ResolvedConfig): VaultScan {
  const files: VaultFile[] = [];
  const unsafeSkipped: string[] = [];
  const matchers = config.exclude.map((p) => new Minimatch(p, { dot: true }));

  const walk = (absDir: string) => {
    let entries;
    try {
      entries = readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const relPath = path
        .relative(config.vaultDir, path.join(absDir, entry.name))
        .split(path.sep)
        .join("/");

      // Default exclusions always win.
      if (matchers.some((m) => m.match(relPath))) continue;
      if (entry.name.startsWith(".") && entry.name !== ".obsidian") continue;

      const absPath = path.join(absDir, entry.name);

      if (entry.isDirectory()) {
        walk(absPath);
        continue;
      }

      if (entry.isSymbolicLink()) {
        // Never follow symlinks whose target leaves the vault.
        let real: string;
        try {
          real = realpathSync(absPath);
        } catch {
          continue; // dangling symlink
        }
        if (!isInsidePath(real, config.vaultRealDir)) {
          unsafeSkipped.push(relPath);
          continue;
        }
      }

      let st;
      try {
        st = statSync(absPath);
      } catch {
        continue;
      }
      if (!st.isFile()) continue;

      const isNote = isNotePath(relPath);
      const isCanvas = isCanvasPath(relPath);
      if (isNote || isCanvas || isAssetPath(relPath)) {
        files.push({
          relPath,
          absPath,
          size: st.size,
          mtimeMs: st.mtimeMs,
          isNote,
          isCanvas,
        });
      }
    }
  };

  walk(config.vaultDir);
  files.sort((a, b) => a.relPath.localeCompare(b.relPath));
  return { files, unsafeSkipped };
}

/** True when `target` is `root` or located underneath it. */
export function isInsidePath(target: string, root: string): boolean {
  const rel = path.relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}
