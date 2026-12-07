import { c, check, cross, dot } from "../ui";
import { formatDuration } from "../../engine/utils";

/** Shared summary printer for sync + watch. */
export function printSummary(
  summary: import("../../engine/types").SyncSummary,
  rootDir: string,
  outputDir: string,
  built: boolean
): void {
  const bits: string[] = [];
  if (summary.newNotes.length) bits.push(`${summary.newNotes.length} new`);
  if (summary.updatedNotes.length) bits.push(`${summary.updatedNotes.length} updated`);
  if (summary.removedNotes.length) bits.push(`${summary.removedNotes.length} removed`);

  if (summary.skippedUnsafe.length) {
    for (const p of summary.skippedUnsafe) {
      console.log(c.yellow(`  ! skipped unsafe symlink: ${p}`));
    }
  }

  if (summary.dryRun) {
    console.log("");
    console.log(c.bold(`  dry run — ${summary.totalNotes} notes in vault`));
    if (bits.length) console.log(`    ${c.dim(bits.join(", "))}`);
    for (const p of summary.newNotes.slice(0, 8)) console.log(`    ${dot(p)}`);
    if (summary.newNotes.length > 8) console.log(c.dim(`    … and ${summary.newNotes.length - 8} more new`));
    for (const p of summary.updatedNotes.slice(0, 8)) console.log(`    ${dot(`~ ${p}`)}`);
    for (const p of summary.removedNotes.slice(0, 8)) console.log(`    ${cross(p)}`);
    console.log(c.dim(`  no files were written (${formatDuration(summary.durationMs)})`));
    console.log("");
    return;
  }

  const assetBits: string[] = [];
  if (summary.updatedAssets.length) assetBits.push(`${summary.updatedAssets.length} asset(s) updated`);
  if (summary.removedAssets.length) assetBits.push(`${summary.removedAssets.length} asset(s) removed`);

  console.log("");
  if (built) {
    console.log(
      check(`synced ${summary.totalNotes} note(s) in ${formatDuration(summary.durationMs)}`)
    );
    if (bits.length) console.log(`  ${dot(bits.join(", "))}`);
    for (const p of [...summary.newNotes, ...summary.updatedNotes].slice(0, 8)) {
      console.log(`  ${dot(p)}`);
    }
    if (summary.newNotes.length + summary.updatedNotes.length > 8) {
      const extra = summary.newNotes.length + summary.updatedNotes.length - 8;
      console.log(c.dim(`  … and ${extra} more`));
    }
    for (const p of summary.removedNotes.slice(0, 5)) console.log(`  ${cross(p)}`);
    if (summary.removedNotes.length > 5) {
      console.log(c.dim(`  … and ${summary.removedNotes.length - 5} more removed`));
    }
    if (assetBits.length) console.log(`  ${dot(assetBits.join(", "))}`);
    console.log(`  ${dot(`output: ${outputDir}`)}`);
  } else {
    console.log(check(`up to date — nothing to do (${formatDuration(summary.durationMs)})`));
    console.log(`  ${dot(`output: ${outputDir}`)}`);
  }
  console.log("");
  void rootDir;
}
